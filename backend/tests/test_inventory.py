def test_inventory_updates_and_negative_rejection(client):
    list_resp = client.get("/api/inventory")
    assert list_resp.status_code == 200
    items = list_resp.json()
    assert len(items) == 10

    patch_resp = client.patch("/api/inventory/ITM-01", json={"available_units": 300})
    assert patch_resp.status_code == 200
    assert patch_resp.json()["available_units"] == 300
    assert patch_resp.json()["version"] == 2

    neg_resp = client.patch("/api/inventory/ITM-01", json={"available_units": -5})
    assert neg_resp.status_code == 422


def test_insufficient_stock_rejection(client):
    # ITM-01 has 240 available units; request 999
    resp = client.post(
        "/api/deliveries",
        json={
            "incident_id": "INC-201",
            "supply_item_id": "ITM-01",
            "quantity": 999,
            "vehicle_id": "VEH-03",
            "route_id": "RTE-02",
        },
    )
    assert resp.status_code == 409
    assert "Insufficient stock" in resp.json()["detail"]
