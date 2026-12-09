def test_create_and_retrieve_incident(client):
    payload = {
        "title": "Ward 4 Floodgate Pump Failure",
        "location_id": "LOC-01",
        "severity": "critical",
        "affected_people": 1200,
        "required_category": "Power & Comms",
        "required_units": 8,
        "description": "Emergency dewatering pump station lost grid power during flood peak.",
    }
    create_resp = client.post("/api/incidents", json=payload)
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["id"].startswith("INC-")
    assert "(DEMO)" in created["title"]
    assert created["status"] == "active"

    get_resp = client.get(f"/api/incidents/{created['id']}")
    assert get_resp.status_code == 200
    assert get_resp.json()["title"] == created["title"]


def test_invalid_incident_input_rejected(client):
    bad_payload = {
        "title": "Bad",
        "location_id": "LOC-01",
        "severity": "extreme_invalid",
        "affected_people": -10,
        "required_category": "Water",
        "required_units": 0,
        "description": "Short",
    }
    resp = client.post("/api/incidents", json=bad_payload)
    assert resp.status_code == 422


def test_incident_status_transitions(client):
    # Valid: active -> responding -> contained -> active
    r1 = client.patch("/api/incidents/INC-201", json={"status": "responding"})
    assert r1.status_code == 200
    assert r1.json()["status"] == "responding"

    r2 = client.patch("/api/incidents/INC-201", json={"status": "contained"})
    assert r2.status_code == 200
    assert r2.json()["status"] == "contained"

    # Invalid: contained -> responding directly (must reopen to active first)
    r_invalid = client.patch("/api/incidents/INC-201", json={"status": "responding"})
    assert r_invalid.status_code == 409

    # Valid: contained -> active
    r3 = client.patch("/api/incidents/INC-201", json={"status": "active"})
    assert r3.status_code == 200
    assert r3.json()["status"] == "active"
