import json
import time
from types import SimpleNamespace

from google.genai import errors as genai_errors

from app.api.ai import get_gemini_service
from app.config import Settings
from app.models.delivery import RoadCorridor
from app.services.gemini_service import GeminiService


def _fake_usage(prompt_tokens=120, response_tokens=80):
    return SimpleNamespace(
        prompt_token_count=prompt_tokens,
        candidates_token_count=response_tokens,
        total_token_count=prompt_tokens + response_tokens,
    )


def _make_mock_client(generate_fn):
    return SimpleNamespace(models=SimpleNamespace(generate_content=generate_fn))


def _override_service(client_app, service: GeminiService):
    client_app.app.dependency_overrides[get_gemini_service] = lambda: service


def test_successful_gemini_analysis_and_history_logging(client):
    valid_analysis_json = json.dumps(
        {
            "emergency_summary": "Riverside Ward 4 clinic faces critical trauma kit depletion at 2.1m flood depth.",
            "risk_assessment": "High life-safety risk for 4,200 residents; direct bridge RTE-01 is blocked.",
            "recommended_priority": "critical",
            "essential_resources": [
                {
                    "category": "Medical",
                    "item_hint": "Trauma & Flood Medical Kits (DEMO)",
                    "requested_quantity": 60,
                    "unit_label": "kits",
                    "rationale": "Fulfill remaining unmet medical demand.",
                }
            ],
            "reasoning_summary": "Prioritized based on critical severity, 4,200 affected residents, and 60 unmet kits.",
            "uncertainties": ["No live weather feed connected; relying on recorded flood depth."],
            "recommended_next_actions": [
                "Approve dispatch of 60 trauma kits from SUP-01 via RTE-02.",
            ],
            "confidence_note": "Grounded in SQLite incident and corridor records.",
        }
    )

    mock_client = _make_mock_client(
        lambda **_kwargs: SimpleNamespace(
            text=valid_analysis_json, usage_metadata=_fake_usage(140, 95)
        )
    )
    settings = Settings(
        gemini_api_key="test-secret-never-leaked",
        gemini_model="gemini-2.5-flash",
        gemini_timeout_seconds=5.0,
        gemini_max_retries=1,
    )
    _override_service(client, GeminiService(settings=settings, client=mock_client))

    status_resp = client.get("/api/ai/status")
    assert status_resp.status_code == 200
    status_data = status_resp.json()
    assert status_data["configured"] is True
    assert status_data["model"] == "gemini-2.5-flash"
    assert "test-secret-never-leaked" not in json.dumps(status_data)

    resp = client.post(
        "/api/ai/analyze/INC-201",
        json={"operator_note": "Prioritize clinic access via northern viaduct."},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["source"] == "gemini_ai"
    assert data["status"] == "success"
    assert data["requires_human_approval"] is True
    assert data["total_tokens"] == 235
    assert data["analysis"]["recommended_priority"] == "critical"

    history_resp = client.get("/api/ai/history")
    assert history_resp.status_code == 200
    assert len(history_resp.json()) == 1
    assert history_resp.json()[0]["source"] == "gemini_ai"

    usage_resp = client.get("/api/ai/usage")
    assert usage_resp.status_code == 200
    usage_data = usage_resp.json()
    assert usage_data["total_requests"] == 1
    assert usage_data["gemini_success_count"] == 1
    assert usage_data["total_tokens"] == 235


def test_invalid_structured_response_triggers_fallback(client):
    mock_client = _make_mock_client(
        lambda **_kwargs: SimpleNamespace(
            text="{not valid json", usage_metadata=_fake_usage()
        )
    )
    settings = Settings(gemini_api_key="fake-key", gemini_max_retries=0)
    _override_service(client, GeminiService(settings=settings, client=mock_client))

    resp = client.post("/api/ai/analyze/INC-201")
    assert resp.status_code == 200
    data = resp.json()
    assert data["source"] == "deterministic_fallback"
    assert data["status"] == "fallback"
    assert "schema validation" in (data["fallback_reason"] or "").lower()


def test_gemini_timeout_triggers_bounded_retry_and_fallback(client):
    calls = {"count": 0}

    def slow_generate(**_kwargs):
        calls["count"] += 1
        time.sleep(0.35)
        return SimpleNamespace(text="{}", usage_metadata=_fake_usage())

    mock_client = _make_mock_client(slow_generate)
    settings = Settings(
        gemini_api_key="fake-key",
        gemini_timeout_seconds=0.05,
        gemini_max_retries=1,
    )
    _override_service(client, GeminiService(settings=settings, client=mock_client))

    resp = client.post("/api/ai/analyze/INC-201")
    assert resp.status_code == 200
    data = resp.json()
    assert calls["count"] == 2  # 1 initial + 1 bounded retry
    assert data["source"] == "deterministic_fallback"
    assert "timed out" in (data["fallback_reason"] or "").lower()


def test_gemini_rate_limit_triggers_fallback(client):
    calls = {"count": 0}

    def rate_limited_generate(**_kwargs):
        calls["count"] += 1
        raise genai_errors.APIError(
            code=429,
            response_json={"error": {"message": "RESOURCE_EXHAUSTED"}},
        )

    mock_client = _make_mock_client(rate_limited_generate)
    settings = Settings(
        gemini_api_key="fake-key",
        gemini_timeout_seconds=2.0,
        gemini_max_retries=1,
    )
    _override_service(client, GeminiService(settings=settings, client=mock_client))

    resp = client.post("/api/ai/analyze/INC-201")
    assert resp.status_code == 200
    data = resp.json()
    assert calls["count"] == 2
    assert data["source"] == "deterministic_fallback"
    assert "rate limit" in (data["fallback_reason"] or "").lower()


def test_missing_api_key_uses_deterministic_fallback(client):
    settings = Settings(gemini_api_key="", gemini_model="gemini-2.5-flash")
    _override_service(client, GeminiService(settings=settings))

    status_resp = client.get("/api/ai/status")
    assert status_resp.status_code == 200
    assert status_resp.json()["configured"] is False
    assert status_resp.json()["fallback_mode_active"] is True

    resp = client.post("/api/ai/analyze/INC-201")
    assert resp.status_code == 200
    data = resp.json()
    assert data["source"] == "deterministic_fallback"
    assert data["status"] == "fallback"
    assert "GEMINI_API_KEY" in (data["fallback_reason"] or "")


def test_invalid_incident_id_returns_404(client):
    settings = Settings(gemini_api_key="")
    _override_service(client, GeminiService(settings=settings))

    r1 = client.post("/api/ai/analyze/INC-DOES-NOT-EXIST")
    assert r1.status_code == 404

    r2 = client.post("/api/ai/prioritize/INC-DOES-NOT-EXIST")
    assert r2.status_code == 404


def test_deterministic_allocation_validation_caps_and_blocks_unsafe_recommendations(
    client, test_db_session_factory
):
    # Mock Gemini returning 3 recommendations:
    # 1. ITM-01 with excessive quantity 9999 -> capped to available stock (240) / vehicle capacity
    # 2. ITM-999 nonexistent -> rejected_unsafe
    # 3. ITM-03 from SUP-02 -> LOC-01 when we block RTE-03 -> rejected_unsafe (all corridors blocked!)
    with test_db_session_factory() as db:
        rte03 = db.get(RoadCorridor, "RTE-03")
        assert rte03 is not None
        rte03.status = "blocked"
        db.commit()

    plan_json = json.dumps(
        {
            "location_priority_order": ["Riverside Ward 4 (DEMO)", "Eastport Harbor District (DEMO)"],
            "recommended_allocations": [
                {
                    "supply_item_id": "ITM-01",
                    "supplier_id": "SUP-01",
                    "supply_name": "Trauma & Flood Medical Kits (DEMO)",
                    "suggested_quantity": 9999,
                    "rationale": "Send maximum possible trauma kits.",
                },
                {
                    "supply_item_id": "ITM-999",
                    "supplier_id": "SUP-01",
                    "supply_name": "Nonexistent Supply",
                    "suggested_quantity": 10,
                    "rationale": "Hallucinated item test.",
                },
                {
                    "supply_item_id": "ITM-03",
                    "supplier_id": "SUP-02",
                    "supply_name": "Potable Water Pallets (1,000L) (DEMO)",
                    "suggested_quantity": 5,
                    "rationale": "Water from SUP-02 via blocked RTE-03.",
                },
            ],
            "allocation_rationale": "Prioritizing Riverside Ward 4 critical clinic.",
            "potential_shortages": ["Blocked western aqueduct corridor limits SUP-02 water."],
            "uncertainties": ["Simulated DEMO scenario."],
        }
    )

    mock_client = _make_mock_client(
        lambda **_kwargs: SimpleNamespace(
            text=plan_json, usage_metadata=_fake_usage(200, 130)
        )
    )
    settings = Settings(gemini_api_key="fake-key", gemini_max_retries=0)
    _override_service(client, GeminiService(settings=settings, client=mock_client))

    resp = client.post("/api/ai/prioritize/INC-201")
    assert resp.status_code == 200
    data = resp.json()
    assert data["source"] == "gemini_ai"
    assert data["requires_human_approval"] is True

    recs = {r["supply_item_id"]: r for r in data["validated_recommendations"]}

    # ITM-01 capped to <= 240 available stock and assigned safe route RTE-02
    itm01 = recs["ITM-01"]
    assert itm01["validation_status"] == "adjusted_to_constraints"
    assert 0 < itm01["validated_quantity"] <= 240
    assert itm01["recommended_route_id"] == "RTE-02"

    # ITM-999 rejected
    assert recs["ITM-999"]["validation_status"] == "rejected_unsafe"
    assert recs["ITM-999"]["validated_quantity"] == 0

    # ITM-03 rejected because RTE-03 is blocked
    assert recs["ITM-03"]["validation_status"] == "rejected_unsafe"
    assert recs["ITM-03"]["validated_quantity"] == 0

    # Verify inventory was NOT automatically mutated (requires human approval!)
    inv_itm01 = next(
        i for i in client.get("/api/inventory").json() if i["id"] == "ITM-01"
    )
    assert inv_itm01["available_units"] == 240


def test_arbitrary_model_name_rejected_by_input_schema(client):
    resp = client.post(
        "/api/ai/analyze/INC-201",
        json={"model_name": "some-arbitrary-model", "operator_note": "test"},
    )
    assert resp.status_code == 422
