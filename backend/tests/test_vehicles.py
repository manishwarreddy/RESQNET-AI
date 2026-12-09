def test_list_create_and_update_vehicles(client):
    resp = client.get("/api/vehicles")
    assert resp.status_code == 200
    assert len(resp.json()) == 6

    create_resp = client.post(
        "/api/vehicles",
        json={
            "call_sign": "RESQ-4X4-999 (DEMO)",
            "vehicle_type": "Utility Support Van",
            "max_weight_kg": 1500.0,
            "max_volume_m3": 7.0,
            "flood_clearance_meters": 0.9,
            "base_supplier_id": "SUP-01",
            "lat": 29.755,
            "lng": -95.389,
        },
    )
    assert create_resp.status_code == 201
    new_veh = create_resp.json()
    assert new_veh["status"] == "available"

    maint_resp = client.patch(
        f"/api/vehicles/{new_veh['id']}", json={"status": "maintenance"}
    )
    assert maint_resp.status_code == 200
    assert maint_resp.json()["status"] == "maintenance"


def test_unavailable_vehicle_and_capacity_rejection(client):
    # VEH-06 is in maintenance -> unavailable
    unavail_resp = client.post(
        "/api/deliveries",
        json={
            "incident_id": "INC-201",
            "supply_item_id": "ITM-01",
            "quantity": 5,
            "vehicle_id": "VEH-06",
            "route_id": "RTE-02",
        },
    )
    assert unavail_resp.status_code == 409
    assert "unavailable" in unavail_resp.json()["detail"].lower()

    # ITM-03 weighs 420 kg per unit; 10 units = 4200 kg > VEH-03 max 1800 kg
    # SUP-02 -> LOC-01 via RTE-03 (clearance 0.8m; VEH-03 has 0.85m)
    cap_resp = client.post(
        "/api/deliveries",
        json={
            "incident_id": "INC-201",
            "supply_item_id": "ITM-03",
            "quantity": 10,
            "vehicle_id": "VEH-03",
            "route_id": "RTE-03",
        },
    )
    assert cap_resp.status_code == 400
    assert "payload limit" in cap_resp.json()["detail"].lower()
