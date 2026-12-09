from concurrent.futures import ThreadPoolExecutor
from app.models.inventory import InventoryItem
from app.schemas.delivery import DeliveryCreate
from app.services.allocation import create_validated_dispatch


def test_blocked_route_rejected(client):
    # RTE-01 is blocked (I-10 River Bridge)
    resp = client.post(
        "/api/deliveries",
        json={
            "incident_id": "INC-201",
            "supply_item_id": "ITM-01",
            "quantity": 10,
            "vehicle_id": "VEH-03",
            "route_id": "RTE-01",
        },
    )
    assert resp.status_code == 409
    assert "blocked corridor" in resp.json()["detail"].lower()


def test_delivery_lifecycle_and_atomic_inventory_updates(client):
    # ITM-01 starts at 240 available, 60 reserved
    create_resp = client.post(
        "/api/deliveries",
        json={
            "incident_id": "INC-201",
            "supply_item_id": "ITM-01",
            "quantity": 10,
            "vehicle_id": "VEH-03",
            "route_id": "RTE-02",
        },
    )
    assert create_resp.status_code == 201
    delivery = create_resp.json()
    assert delivery["status"] == "pending"
    assert delivery["total_weight_kg"] == 85.0

    inv = next(i for i in client.get("/api/inventory").json() if i["id"] == "ITM-01")
    assert inv["available_units"] == 230
    assert inv["reserved_units"] == 70

    veh = next(v for v in client.get("/api/vehicles").json() if v["id"] == "VEH-03")
    assert veh["status"] == "assigned"

    # Progress delivery: pending -> dispatched -> in_transit -> delivered
    for next_status in ("dispatched", "in_transit", "delivered"):
        patch_resp = client.patch(
            f"/api/deliveries/{delivery['id']}", json={"status": next_status}
        )
        assert patch_resp.status_code == 200
        assert patch_resp.json()["status"] == next_status

    veh_after = next(v for v in client.get("/api/vehicles").json() if v["id"] == "VEH-03")
    assert veh_after["status"] == "available"
    assert veh_after["current_load_kg"] == 0.0

    inv_after = next(i for i in client.get("/api/inventory").json() if i["id"] == "ITM-01")
    assert inv_after["reserved_units"] == 60


def test_concurrent_stock_reservation_transaction_integrity(test_db_session_factory):
    # Set ITM-01 available_units to 15, then run two concurrent requests for 10 units each
    # using two distinct available vehicles (VEH-01 and VEH-03).
    # Only ONE request may succeed; inventory must remain >= 0 (5 left, not -5).
    with test_db_session_factory() as db:
        item = db.get(InventoryItem, "ITM-01")
        assert item is not None
        item.available_units = 15
        db.commit()

    def attempt_dispatch(vehicle_id: str) -> str:
        with test_db_session_factory() as session:
            try:
                create_validated_dispatch(
                    session,
                    DeliveryCreate(
                        incident_id="INC-201",
                        supply_item_id="ITM-01",
                        quantity=10,
                        vehicle_id=vehicle_id,
                        route_id="RTE-02",
                    ),
                )
                return "ok"
            except Exception as exc:
                return f"err:{exc}"

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(attempt_dispatch, ["VEH-01", "VEH-03"]))

    assert results.count("ok") == 1
    assert sum(1 for r in results if r.startswith("err:")) == 1

    with test_db_session_factory() as db:
        final_item = db.get(InventoryItem, "ITM-01")
        assert final_item is not None
        assert final_item.available_units == 5
