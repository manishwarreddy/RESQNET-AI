import json
from types import SimpleNamespace

from app.api.ai import get_gemini_service
from app.config import Settings
from app.models.delivery import RoadCorridor
from app.models.inventory import InventoryItem
from app.models.swarm import SwarmRun
from app.models.vehicle import Vehicle
from app.services.gemini_service import GeminiService
from app.services.swarm_orchestrator import SwarmOrchestrator, execute_swarm_run


def _fake_usage(prompt_tokens=150, response_tokens=100):
    return SimpleNamespace(
        prompt_token_count=prompt_tokens,
        candidates_token_count=response_tokens,
        total_token_count=prompt_tokens + response_tokens,
    )


def _mock_swarm_gemini_service() -> GeminiService:
    analysis_json = json.dumps(
        {
            "emergency_summary": "Riverside Ward 4 clinic requires urgent medical resupply.",
            "risk_assessment": "2.1m flood depth; 4,200 residents impacted.",
            "recommended_priority": "critical",
            "essential_resources": [
                {
                    "category": "Medical",
                    "item_hint": "Trauma & Flood Medical Kits (DEMO)",
                    "requested_quantity": 60,
                    "unit_label": "kits",
                    "rationale": "Fulfill remaining 60-unit deficit.",
                }
            ],
            "reasoning_summary": "Critical medical depletion at Riverside Ward 4.",
            "uncertainties": ["No live weather feed connected."],
            "recommended_next_actions": ["Human approval required before dispatch."],
            "confidence_note": "Grounded in SQLite records.",
        }
    )
    prioritization_json = json.dumps(
        {
            "location_priority_order": ["Riverside Ward 4 (DEMO)"],
            "recommended_allocations": [
                {
                    "supply_item_id": "ITM-01",
                    "supplier_id": "SUP-01",
                    "supply_name": "Trauma & Flood Medical Kits (DEMO)",
                    "suggested_quantity": 60,
                    "rationale": "Match unmet trauma kit demand from nearest depot.",
                }
            ],
            "allocation_rationale": "Prioritizing Riverside Ward 4 based on critical severity.",
            "potential_shortages": [],
            "uncertainties": ["Simulated DEMO scenario."],
        }
    )

    def generate_fn(**kwargs):
        schema = kwargs["config"].response_schema
        text = (
            analysis_json
            if schema.__name__ == "GeminiEmergencyAnalysis"
            else prioritization_json
        )
        return SimpleNamespace(text=text, usage_metadata=_fake_usage())

    mock_client = SimpleNamespace(
        models=SimpleNamespace(generate_content=generate_fn)
    )
    settings = Settings(gemini_api_key="test-key", gemini_max_retries=0)
    return GeminiService(settings=settings, client=mock_client)


def test_full_six_agent_orchestration_execution_order_and_shared_state(client):
    client.app.dependency_overrides[get_gemini_service] = _mock_swarm_gemini_service

    agents_resp = client.get("/api/swarm/agents")
    assert agents_resp.status_code == 200
    assert len(agents_resp.json()) == 6

    trigger_resp = client.post(
        "/api/swarm/run/INC-201",
        json={"operator_note": "Verify northern viaduct bypass before staging."},
    )
    assert trigger_resp.status_code == 201
    run_id = trigger_resp.json()["id"]
    assert run_id.startswith("SWARM-")

    detail_resp = client.get(f"/api/swarm/runs/{run_id}")
    assert detail_resp.status_code == 200
    detail = detail_resp.json()

    assert detail["status"] == "COMPLETED"
    assert detail["current_step"] == 6
    assert detail["used_gemini_ai"] is True
    assert detail["requires_human_approval"] is True
    assert len(detail["agents"]) == 6
    assert [a["step_order"] for a in detail["agents"]] == [1, 2, 3, 4, 5, 6]
    assert [a["agent_id"] for a in detail["agents"]] == [
        "AGT-1-EMERGENCY",
        "AGT-2-HAZARD",
        "AGT-3-SUPPLY",
        "AGT-4-PRIORITY",
        "AGT-5-ROUTE",
        "AGT-6-LOGISTICS",
    ]
    assert all(a["status"] == "COMPLETED" for a in detail["agents"])

    # Shared state passed cleanly between agents
    shared = detail["shared_state"]
    for key in (
        "emergency_assessment",
        "hazard_assessment",
        "supply_intelligence",
        "priority_allocation",
        "route_intelligence",
        "final_plan",
    ):
        assert key in shared

    # Agent 2 never claims live weather; Agent 5 never claims live traffic/GPS
    assert "unknown" in shared["hazard_assessment"]["live_weather_feed"].lower()
    assert "unknown" in shared["route_intelligence"]["traffic_and_gps_status"].lower()

    # Final consolidated plan requires human approval & leaves inventory untouched
    plan = detail["final_plan"]
    assert plan["feasible"] is True
    assert plan["requires_human_approval"] is True
    assert plan["proposed_dispatches"][0]["route_id"] == "RTE-02"
    assert plan["proposed_dispatches"][0]["validated_quantity"] == 60

    inv = next(i for i in client.get("/api/inventory").json() if i["id"] == "ITM-01")
    assert inv["available_units"] == 240  # Not auto-reserved!

    # History persisted
    runs_resp = client.get("/api/swarm/runs")
    assert runs_resp.status_code == 200
    assert any(r["id"] == run_id for r in runs_resp.json())


def test_swarm_gemini_unavailable_uses_deterministic_fallback(client):
    client.app.dependency_overrides[get_gemini_service] = lambda: GeminiService(
        settings=Settings(gemini_api_key="")
    )

    resp = client.post("/api/swarm/run/INC-201")
    assert resp.status_code == 201
    run_id = resp.json()["id"]

    detail = client.get(f"/api/swarm/runs/{run_id}").json()
    assert detail["status"] == "FALLBACK"
    assert detail["used_gemini_ai"] is False
    assert detail["agents"][0]["status"] == "FALLBACK"
    assert detail["agents"][3]["status"] == "FALLBACK"
    assert detail["final_plan"]["feasible"] is True
    assert detail["final_plan"]["requires_human_approval"] is True


def test_swarm_missing_incident_and_run_return_404(client):
    assert client.post("/api/swarm/run/INC-UNKNOWN").status_code == 404
    assert client.get("/api/swarm/runs/SWARM-UNKNOWN").status_code == 404


def test_swarm_insufficient_inventory_flags_human_review(
    client, test_db_session_factory
):
    client.app.dependency_overrides[get_gemini_service] = lambda: GeminiService(
        settings=Settings(gemini_api_key="")
    )
    with test_db_session_factory() as db:
        for item_id in ("ITM-01", "ITM-02"):
            item = db.get(InventoryItem, item_id)
            assert item is not None
            item.available_units = 0
        db.commit()

    run_id = client.post("/api/swarm/run/INC-201").json()["id"]
    detail = client.get(f"/api/swarm/runs/{run_id}").json()
    assert detail["status"] == "NEEDS_HUMAN_REVIEW"
    assert detail["agents"][2]["status"] == "NEEDS_HUMAN_REVIEW"
    assert detail["final_plan"]["feasible"] is False
    assert len(detail["final_plan"]["shortages"]) > 0


def test_swarm_blocked_routes_prevent_unsafe_plan(client, test_db_session_factory):
    client.app.dependency_overrides[get_gemini_service] = lambda: GeminiService(
        settings=Settings(gemini_api_key="")
    )
    with test_db_session_factory() as db:
        for cor in db.query(RoadCorridor).filter(RoadCorridor.to_id == "LOC-01").all():
            cor.status = "blocked"
        db.commit()

    run_id = client.post("/api/swarm/run/INC-201").json()["id"]
    detail = client.get(f"/api/swarm/runs/{run_id}").json()
    assert detail["status"] == "NEEDS_HUMAN_REVIEW"
    assert detail["agents"][4]["status"] == "NEEDS_HUMAN_REVIEW"
    assert detail["final_plan"]["feasible"] is False
    assert len(detail["final_plan"]["conflicts_and_blockers"]) > 0


def test_swarm_unavailable_vehicles_prevent_dispatch_plan(
    client, test_db_session_factory
):
    client.app.dependency_overrides[get_gemini_service] = lambda: GeminiService(
        settings=Settings(gemini_api_key="")
    )
    with test_db_session_factory() as db:
        for veh in db.query(Vehicle).filter(Vehicle.status == "available").all():
            veh.status = "maintenance"
        db.commit()

    run_id = client.post("/api/swarm/run/INC-201").json()["id"]
    detail = client.get(f"/api/swarm/runs/{run_id}").json()
    assert detail["status"] == "NEEDS_HUMAN_REVIEW"
    assert detail["final_plan"]["feasible"] is False


def test_swarm_agent_failure_halts_safely(client, test_db_session_factory):
    run_id = client.post("/api/swarm/run/INC-201").json()["id"]
    # Reset a fresh run and force step 3 failure cleanly
    with test_db_session_factory() as db:
        run = db.get(SwarmRun, run_id)
        assert run is not None

    from app.services.swarm_orchestrator import create_swarm_run

    with test_db_session_factory() as db:
        run2 = create_swarm_run(db, "INC-202")
        run2_id = run2.id

    class BrokenSupplyOrchestrator(SwarmOrchestrator):
        def step_3_supply_intelligence(self, db, shared_state):
            raise RuntimeError("Simulated SQLite supplier read failure")

    execute_swarm_run(
        run_id=run2_id,
        session_factory=test_db_session_factory,
        orchestrator=BrokenSupplyOrchestrator(
            gemini_service=GeminiService(settings=Settings(gemini_api_key=""))
        ),
    )

    detail = client.get(f"/api/swarm/runs/{run2_id}").json()
    assert detail["status"] == "FAILED"
    assert "step 3" in (detail["error_message"] or "").lower()
    assert detail["agents"][2]["status"] == "FAILED"
    assert detail["agents"][3]["status"] == "PENDING"
    assert detail["agents"][5]["status"] == "PENDING"


def test_duplicate_active_swarm_run_rejected(client, test_db_session_factory):
    from app.services.swarm_orchestrator import create_swarm_run

    with test_db_session_factory() as db:
        create_swarm_run(db, "INC-201")

    dup_resp = client.post("/api/swarm/run/INC-201")
    assert dup_resp.status_code == 409
