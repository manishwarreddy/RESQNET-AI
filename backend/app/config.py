from functools import lru_cache
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    app_name: str = Field(default="RESQNET AI Backend")
    app_env: str = Field(default="development")
    database_url: str = Field(default="sqlite:///./resqnet_demo.db")
    allowed_origins: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173"
    )
    demo_seed_on_startup: bool = Field(default=True)

    # Phase 3 Gemini configuration (server-side only; never exposed to clients)
    gemini_api_key: str = Field(default="")
    gemini_model: str = Field(default="gemini-2.5-flash")
    gemini_timeout_seconds: float = Field(default=15.0, gt=0.0, le=60.0)
    gemini_max_retries: int = Field(default=2, ge=0, le=5)

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated origins into a sanitized allowlist."""
        return [
            origin.strip()
            for origin in self.allowed_origins.split(",")
            if origin.strip() and origin.strip() != "*"
        ]

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
