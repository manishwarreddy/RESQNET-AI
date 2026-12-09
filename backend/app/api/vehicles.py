from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.agent_log import AgentActivityLog
from app.models.supplier import Supplier
from app.models.vehicle import Vehicle
from app.schemas.vehicle import VehicleCreate, VehicleOut, VehicleUpdate

router = APIRouter(tags=["Vehicles"])


@router.get("/vehicles", response_model=list[VehicleOut])
def list_vehicles(db: Session = Depends(get_db)):
    return list(db.scalars(select(Vehicle).order_by(Vehicle.id)))


@router.post("/vehicles", response_model=VehicleOut, status_code=status.HTTP_201_CREATED)
def create_vehicle(payload: VehicleCreate, db: Session = Depends(get_db)):
    supplier = db.get(Supplier, payload.base_supplier_id)
    if not supplier:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Base supplier '{payload.base_supplier_id}' not found.",
        )

    count = db.scalar(select(func.count()).select_from(Vehicle)) or 0
    num = 1 + count
    while db.get(Vehicle, f"VEH-{num:02d}") is not None:
        num += 1
    vehicle_id = f"VEH-{num:02d}"

    now = datetime.now(timezone.utc)
    vehicle = Vehicle(
        id=vehicle_id,
        call_sign=payload.call_sign.strip(),
        vehicle_type=payload.vehicle_type.strip(),
        status="available",
        max_weight_kg=payload.max_weight_kg,
        max_volume_m3=payload.max_volume_m3,
        flood_clearance_meters=payload.flood_clearance_meters,
        current_load_kg=0.0,
        base_supplier_id=payload.base_supplier_id,
        assigned_delivery_id=None,
        lat=payload.lat,
        lng=payload.lng,
        is_demo=True,
        created_at=now,
        updated_at=now,
    )
    db.add(vehicle)
    db.commit()
    db.refresh(vehicle)
    return vehicle


@router.patch("/vehicles/{vehicle_id}", response_model=VehicleOut)
def update_vehicle(
    vehicle_id: str, payload: VehicleUpdate, db: Session = Depends(get_db)
):
    vehicle = db.get(Vehicle, vehicle_id)
    if not vehicle:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Vehicle '{vehicle_id}' not found.",
        )

    if payload.current_load_kg is not None:
        if payload.current_load_kg > vehicle.max_weight_kg:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Load ({payload.current_load_kg} kg) exceeds vehicle max payload "
                    f"({vehicle.max_weight_kg} kg)."
                ),
            )
        vehicle.current_load_kg = payload.current_load_kg

    now = datetime.now(timezone.utc)
    if payload.status is not None:
        if (
            vehicle.status in {"assigned", "en_route"}
            and payload.status == "maintenance"
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Cannot set vehicle '{vehicle.call_sign}' to maintenance while it is "
                    f"'{vehicle.status}' on an active delivery."
                ),
            )
        vehicle.status = payload.status
        db.add(
            AgentActivityLog(
                agent_id="AGT-FLEET",
                agent_name="Fleet Dispatch Coordinator Agent",
                category="system",
                severity="moderate" if payload.status == "maintenance" else "success",
                title=f"Vehicle {vehicle.call_sign} -> {payload.status.upper()} (DEMO)",
                detail="Fleet readiness status updated via API.",
                incident_id=None,
                execution_mode="deterministic_local",
                is_demo=True,
                created_at=now,
                updated_at=now,
            )
        )

    vehicle.updated_at = now
    db.commit()
    db.refresh(vehicle)
    return vehicle
