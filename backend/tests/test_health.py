from app.models.incident import AffectedLocation, Incident
from app.models.supplier import Supplier
from app.models.vehicle import Vehicle
from app.services.demo_seed import seed_demo_data


def test_health_endpoint(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["database"] == "connected"
    assert data["demo_mode"] is True
    assert data["gemini_integrated"] is True
    assert isinstance(data["gemini_configured"], bool)


def test_duplicate_seed_prevention(test_db_session_factory):
    with test_db_session_factory() as db:
        first_locations = db.query(AffectedLocation).count()
        first_suppliers = db.query(Supplier).count()
        first_vehicles = db.query(Vehicle).count()
        first_incidents = db.query(Incident).count()

        assert first_locations == 3
        assert first_suppliers == 5
        assert first_vehicles == 6
        assert first_incidents == 4

        result = seed_demo_data(db)
        assert result["inserted"] == 0

        assert db.query(AffectedLocation).count() == 3
        assert db.query(Supplier).count() == 5
        assert db.query(Vehicle).count() == 6
        assert db.query(Incident).count() == 4


def test_agent_logs_and_locations_endpoints(client):
    logs_resp = client.get("/api/agents/logs")
    assert logs_resp.status_code == 200
    logs = logs_resp.json()
    assert len(logs) >= 5
    assert all(log["is_demo"] is True for log in logs)

    loc_resp = client.get("/api/locations")
    assert loc_resp.status_code == 200
    assert len(loc_resp.json()) == 3
