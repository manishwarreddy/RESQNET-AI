from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models.agent_log import AgentActivityLog
from app.models.delivery import Delivery, RoadCorridor
from app.models.incident import AffectedLocation, Incident
from app.models.inventory import InventoryItem
from app.models.vehicle import Vehicle
from app.schemas.delivery import DeliveryCreate
from app.services.routing import evaluate_corridor_safety

SEVERITY_WEIGHTS: dict[str, int] = {
    "critical": 45,
    "high": 30,
    "moderate": 18,
    "low": 8,
}

ALLOWED_INCIDENT_TRANSITIONS: dict[str, set[str]] = {
    "active": {"responding", "contained"},
    "responding": {"contained", "active"},
    "contained": {"active"},
}

ALLOWED_DELIVERY_TRANSITIONS: dict[str, set[str]] = {
    "pending": {"dispatched"},
    "dispatched": {"in_transit"},
    "in_transit": {"delivered"},
    "delivered": set(),
}


def compute_priority_score(
    incident: Incident, location: AffectedLocation | None
) -> int:
    """Deterministic 0-100 emergency priority scoring."""
    severity_points = SEVERITY_WEIGHTS.get(incident.severity, 8)
    population_points = min(20, round(incident.affected_people / 250))
    vulnerability_points = (
        min(20, round(location.vulnerability_score * 2)) if location else 10
    )
    remaining = max(0, incident.required_units - incident.allocated_units)
    unmet_ratio = (
        remaining / incident.required_units if incident.required_units > 0 else 0.0
    )
    unmet_demand_points = round(unmet_ratio * 15)
    return min(
        100,
        severity_points + population_points + vulnerability_points + unmet_demand_points,
    )


def validate_incident_status_transition(current_status: str, next_status: str) -> None:
    """Reject invalid incident status transitions."""
    if current_status == next_status:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Incident is already in '{current_status}' status.",
        )
    allowed = ALLOWED_INCIDENT_TRANSITIONS.get(current_status, set())
    if next_status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Invalid incident status transition from '{current_status}' to '{next_status}'."
            ),
        )


def _next_delivery_id(db: Session) -> str:
    count = db.scalar(select(func.count()).select_from(Delivery)) or 0
    candidate_num = 1001 + count
    while db.get(Delivery, f"DEL-{candidate_num}") is not None:
        candidate_num += 1
    return f"DEL-{candidate_num}"


def create_validated_dispatch(db: Session, payload: DeliveryCreate) -> Delivery:
    """
    Validate stock, vehicle capacity, and route safety, then reserve inventory
    and assign the vehicle atomically inside a single database transaction.
    """
    try:
        incident = db.get(Incident, payload.incident_id)
        if not incident:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Incident '{payload.incident_id}' not found.",
            )
        if incident.status == "contained":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot dispatch supplies to a contained incident.",
            )

        item = db.get(InventoryItem, payload.supply_item_id)
        if not item:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Inventory item '{payload.supply_item_id}' not found.",
            )
        if payload.quantity > item.available_units:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Insufficient stock for '{item.name}': requested {payload.quantity} "
                    f"{item.unit_label}, available {item.available_units} {item.unit_label}."
                ),
            )

        vehicle = db.get(Vehicle, payload.vehicle_id)
        if not vehicle:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Vehicle '{payload.vehicle_id}' not found.",
            )
        if vehicle.status != "available":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Vehicle '{vehicle.call_sign}' is '{vehicle.status}' and unavailable for dispatch."
                ),
            )

        corridor = db.get(RoadCorridor, payload.route_id)
        if not corridor:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Route corridor '{payload.route_id}' not found.",
            )
        if corridor.from_id != item.supplier_id or corridor.to_id != incident.location_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Corridor '{corridor.id}' does not connect supplier '{item.supplier_id}' "
                    f"to location '{incident.location_id}'."
                ),
            )

        safety = evaluate_corridor_safety(corridor, vehicle.flood_clearance_meters)
        if not safety.is_safe:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=safety.reason,
            )

        total_weight_kg = round(payload.quantity * item.unit_weight_kg, 2)
        total_volume_m3 = round(payload.quantity * item.unit_volume_m3, 2)

        if total_weight_kg > vehicle.max_weight_kg:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Cargo weight ({total_weight_kg} kg) exceeds vehicle '{vehicle.call_sign}' "
                    f"payload limit ({vehicle.max_weight_kg} kg)."
                ),
            )
        if total_volume_m3 > vehicle.max_volume_m3:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Cargo volume ({total_volume_m3} m3) exceeds vehicle '{vehicle.call_sign}' "
                    f"volume limit ({vehicle.max_volume_m3} m3)."
                ),
            )

        now = datetime.now(timezone.utc)

        # Atomic optimistic concurrency check prevents two concurrent requests reserving same stock
        inv_result = db.execute(
            update(InventoryItem)
            .where(
                InventoryItem.id == item.id,
                InventoryItem.available_units >= payload.quantity,
                InventoryItem.version == item.version,
            )
            .values(
                available_units=InventoryItem.available_units - payload.quantity,
                reserved_units=InventoryItem.reserved_units + payload.quantity,
                version=InventoryItem.version + 1,
                updated_at=now,
            )
        )
        if inv_result.rowcount != 1:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Concurrent inventory reservation conflict or insufficient stock.",
            )

        delivery_id = _next_delivery_id(db)

        # Atomic vehicle reservation check prevents double-booking the same vehicle
        veh_result = db.execute(
            update(Vehicle)
            .where(Vehicle.id == vehicle.id, Vehicle.status == "available")
            .values(
                status="assigned",
                current_load_kg=total_weight_kg,
                assigned_delivery_id=delivery_id,
                updated_at=now,
            )
        )
        if veh_result.rowcount != 1:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Concurrent vehicle assignment conflict for '{vehicle.call_sign}'.",
            )

        location = db.get(AffectedLocation, incident.location_id)
        priority_score = compute_priority_score(incident, location)

        incident.allocated_units += payload.quantity
        if incident.status == "active":
            incident.status = "responding"
        incident.updated_at = now

        delivery = Delivery(
            id=delivery_id,
            incident_id=incident.id,
            location_id=incident.location_id,
            supplier_id=item.supplier_id,
            supply_item_id=item.id,
            supply_name=item.name,
            category=item.category,
            quantity=payload.quantity,
            total_weight_kg=total_weight_kg,
            total_volume_m3=total_volume_m3,
            vehicle_id=vehicle.id,
            route_id=corridor.id,
            status="pending",
            priority_score=priority_score,
            is_demo=True,
            created_at=now,
            updated_at=now,
        )
        db.add(delivery)

        db.add(
            AgentActivityLog(
                agent_id="AGT-FLEET",
                agent_name="Fleet Dispatch Coordinator Agent",
                category="dispatch",
                severity="info",
                title=f"Dispatch {delivery_id} Scheduled (DEMO)",
                detail=(
                    f"{payload.quantity} {item.unit_label} of {item.name} assigned to "
                    f"{vehicle.call_sign} via {corridor.name}."
                ),
                incident_id=incident.id,
                execution_mode="deterministic_local",
                is_demo=True,
                created_at=now,
                updated_at=now,
            )
        )

        db.commit()
        db.refresh(delivery)
        return delivery
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise


def update_delivery_status(
    db: Session, delivery_id: str, next_status: str
) -> Delivery:
    """Advance delivery status and update vehicle & reserved inventory atomically."""
    try:
        delivery = db.get(Delivery, delivery_id)
        if not delivery:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Delivery '{delivery_id}' not found.",
            )

        allowed = ALLOWED_DELIVERY_TRANSITIONS.get(delivery.status, set())
        if next_status not in allowed:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Invalid delivery transition from '{delivery.status}' to '{next_status}'."
                ),
            )

        now = datetime.now(timezone.utc)
        delivery.status = next_status
        delivery.updated_at = now

        vehicle = db.get(Vehicle, delivery.vehicle_id)
        if vehicle:
            if next_status in {"dispatched", "in_transit"}:
                vehicle.status = "en_route"
            elif next_status == "delivered":
                vehicle.status = "available"
                vehicle.current_load_kg = 0.0
                vehicle.assigned_delivery_id = None
            vehicle.updated_at = now

        if next_status == "delivered":
            item = db.get(InventoryItem, delivery.supply_item_id)
            if item:
                item.reserved_units = max(0, item.reserved_units - delivery.quantity)
                item.updated_at = now

        db.add(
            AgentActivityLog(
                agent_id="AGT-FLEET",
                agent_name="Fleet Dispatch Coordinator Agent",
                category="delivery" if next_status == "delivered" else "dispatch",
                severity="success" if next_status == "delivered" else "info",
                title=f"Delivery {delivery.id} -> {next_status.replace('_', ' ').upper()} (DEMO)",
                detail=(
                    f"{delivery.quantity} units ({delivery.supply_name}) updated to "
                    f"{next_status.replace('_', ' ')}."
                ),
                incident_id=delivery.incident_id,
                execution_mode="deterministic_local",
                is_demo=True,
                created_at=now,
                updated_at=now,
            )
        )

        db.commit()
        db.refresh(delivery)
        return delivery
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
