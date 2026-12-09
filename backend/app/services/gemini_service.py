from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from dataclasses import dataclass
import logging
import time
from typing import Generic, TypeVar

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import BaseModel, ValidationError

from app.config import Settings, get_settings

logger = logging.getLogger("resqnet.gemini")

T = TypeVar("T", bound=BaseModel)

MAX_PROMPT_CHARS = 12_000


class GeminiServiceError(Exception):
    """Base exception for sanitized Gemini service failures."""


class GeminiMissingKeyError(GeminiServiceError):
    pass


class GeminiTimeoutError(GeminiServiceError):
    pass


class GeminiRateLimitError(GeminiServiceError):
    pass


class GeminiInvalidResponseError(GeminiServiceError):
    pass


class GeminiUnavailableError(GeminiServiceError):
    pass


@dataclass(frozen=True)
class GeminiCallResult(Generic[T]):
    parsed: T
    model_name: str
    latency_ms: int
    prompt_tokens: int
    response_tokens: int
    total_tokens: int


class GeminiService:
    """Wrapper around the official google-genai SDK with strict validation, timeouts, and bounded retries."""

    def __init__(
        self,
        settings: Settings | None = None,
        client: genai.Client | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._injected_client = client
        self._client: genai.Client | None = client

    @property
    def is_configured(self) -> bool:
        return bool(self.settings.gemini_api_key.strip()) or self._injected_client is not None

    def _get_client(self) -> genai.Client:
        if self._client is not None:
            return self._client
        api_key = self.settings.gemini_api_key.strip()
        if not api_key:
            raise GeminiMissingKeyError("GEMINI_API_KEY is not configured in backend environment.")
        timeout_ms = max(1000, int(self.settings.gemini_timeout_seconds * 1000))
        self._client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=timeout_ms),
        )
        return self._client

    def _invoke_once(
        self,
        client: genai.Client,
        prompt: str,
        system_instruction: str,
        schema: type[T],
    ):
        config = types.GenerateContentConfig(
            system_instruction=system_instruction,
            response_mime_type="application/json",
            response_schema=schema,
            temperature=0.2,
        )
        return client.models.generate_content(
            model=self.settings.gemini_model,
            contents=prompt,
            config=config,
        )

    def generate_structured(
        self,
        prompt: str,
        system_instruction: str,
        schema: type[T],
    ) -> GeminiCallResult[T]:
        """Execute a bounded, schema-validated structured Gemini request."""
        if len(prompt) > MAX_PROMPT_CHARS:
            raise GeminiInvalidResponseError(
                f"Prompt exceeds maximum permitted size ({MAX_PROMPT_CHARS} chars)."
            )

        client = self._get_client()
        attempts = self.settings.gemini_max_retries + 1
        start = time.perf_counter()
        last_error: GeminiServiceError | None = None

        for attempt in range(attempts):
            try:
                with ThreadPoolExecutor(max_workers=1) as executor:
                    future = executor.submit(
                        self._invoke_once, client, prompt, system_instruction, schema
                    )
                    response = future.result(timeout=self.settings.gemini_timeout_seconds)

                raw_text = getattr(response, "text", None)
                if not raw_text or not isinstance(raw_text, str):
                    raise GeminiInvalidResponseError(
                        "Gemini returned an empty or non-text response."
                    )

                try:
                    parsed = schema.model_validate_json(raw_text)
                except ValidationError as exc:
                    raise GeminiInvalidResponseError(
                        f"Gemini response failed schema validation: {exc.error_count()} field error(s)."
                    ) from exc

                usage = getattr(response, "usage_metadata", None)
                prompt_tokens = int(getattr(usage, "prompt_token_count", 0) or 0)
                response_tokens = int(getattr(usage, "candidates_token_count", 0) or 0)
                total_tokens = int(
                    getattr(usage, "total_token_count", 0)
                    or (prompt_tokens + response_tokens)
                )
                latency_ms = max(1, int((time.perf_counter() - start) * 1000))

                logger.info(
                    "Gemini structured call succeeded: model=%s latency_ms=%d total_tokens=%d",
                    self.settings.gemini_model,
                    latency_ms,
                    total_tokens,
                )

                return GeminiCallResult(
                    parsed=parsed,
                    model_name=self.settings.gemini_model,
                    latency_ms=latency_ms,
                    prompt_tokens=prompt_tokens,
                    response_tokens=response_tokens,
                    total_tokens=total_tokens,
                )

            except FuturesTimeoutError as exc:
                last_error = GeminiTimeoutError(
                    f"Gemini API request timed out after {self.settings.gemini_timeout_seconds}s."
                )
                logger.warning(
                    "Gemini call timed out (attempt %d/%d)", attempt + 1, attempts
                )
                if attempt + 1 < attempts:
                    time.sleep(0.25 * (attempt + 1))
                else:
                    raise last_error from exc

            except GeminiInvalidResponseError:
                logger.warning("Gemini returned invalid structured payload.")
                raise

            except genai_errors.APIError as exc:
                code = getattr(exc, "code", None)
                msg = str(exc)
                if code == 429 or "RESOURCE_EXHAUSTED" in msg or "429" in msg:
                    last_error = GeminiRateLimitError(
                        "Gemini API rate limit reached; switching to deterministic fallback."
                    )
                    logger.warning(
                        "Gemini rate limit hit (attempt %d/%d)", attempt + 1, attempts
                    )
                    if attempt + 1 < attempts:
                        time.sleep(0.4 * (attempt + 1))
                        continue
                    raise last_error from exc

                if code in (401, 403):
                    raise GeminiUnavailableError(
                        "Gemini API authentication failed (check server-side GEMINI_API_KEY)."
                    ) from exc

                last_error = GeminiUnavailableError(
                    f"Gemini API service error (status={code or 'unknown'})."
                )
                logger.warning(
                    "Gemini API error status=%s (attempt %d/%d)",
                    code,
                    attempt + 1,
                    attempts,
                )
                if attempt + 1 < attempts and code in (500, 502, 503, 504):
                    time.sleep(0.3 * (attempt + 1))
                    continue
                raise last_error from exc

            except TimeoutError as exc:
                last_error = GeminiTimeoutError("Gemini API transport timed out.")
                if attempt + 1 < attempts:
                    time.sleep(0.25 * (attempt + 1))
                    continue
                raise last_error from exc

            except Exception as exc:
                # Never expose raw SDK exception details or credentials
                logger.warning("Unexpected Gemini client failure: %s", type(exc).__name__)
                raise GeminiUnavailableError(
                    f"Gemini API unavailable ({type(exc).__name__})."
                ) from exc

        if last_error is not None:
            raise last_error
        raise GeminiUnavailableError("Gemini API request failed.")
