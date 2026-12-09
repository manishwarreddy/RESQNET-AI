from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.agent_log import AgentActivityLog
from app.models.delivery import Delivery, RoadCorridor
from app.schemas.delivery import (
    AgentActivityLogOut,
    DeliveryCreate,
    DeliveryOut,
    DeliveryUpdate,
    RoadCorridorOut,
    RoadCorridorUpdate,
)
from app.services.allocation import create_validated_dispatch, update_delivery_status
from app.services.demo_seed import reset_demo_data

router = APIRouter(tags=["Deliveries, Routes & Agent Logs"])


@router.get("/deliveries", response_model=list[DeliveryOut])
def list_deliveries(db: Session = Depends(get_db)):
    return list(
        db.scalars(select(Delivery).order_by(Delivery.created_at.desc(), Delivery.id))
    )


@router.post("/deliveries", response_model=DeliveryOut, status_code=status.HTTP_201_CREATED)
def create_delivery(payload: DeliveryCreate, db: Session = Depends(get_db)):
    return create_validated_dispatch(db, payload)


@router.patch("/deliveries/{delivery_id}", response_model=DeliveryOut)
def patch_delivery(
    delivery_id: str, payload: DeliveryUpdate, db: Session = Depends(get_db)
):
    return update_delivery_status(db, delivery_id, payload.status)


@router.get("/routes", response_model=list[RoadCorridorOut])
def list_routes(db: Session = Depends(get_db)):
    return list(db.scalars(select(RoadCorridor).order_by(RoadCorridor.id)))


@router.patch("/routes/{corridor_id}", response_model=RoadCorridorOut)
def update_route_status(
    corridor_id: str, payload: RoadCorridorUpdate, db: Session = Depends(get_db)
):
    corridor = db.get(RoadCorridor, corridor_id)
    if not corridor:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Road corridor '{corridor_id}' not found.",
        )
    now = datetime.now(timezone.utc)
    corridor.status = payload.status
    corridor.updated_at = now
    db.add(
        AgentActivityLog(
            agent_id="AGT-ROUTER",
            agent_name="Route Intelligence Agent",
            category="hazard",
            severity=(
                "critical"
                if payload.status == "blocked"
                else "high"
                if payload.status == "restricted"
                else "success"
            ),
            title=f"Corridor {corridor.id} Marked {payload.status.upper()} (DEMO)",
            detail=f"{corridor.name} access updated via API.",
            incident_id=None,
            execution_mode="deterministic_local",
            is_demo=True,
            created_at=now,
            updated_at=now,
        )
    )
    db.commit()
    db.refresh(corridor)
    return corridor


@router.get("/agents/logs", response_model=list[AgentActivityLogOut])
def list_agent_logs(db: Session = Depends(get_db)):
    return list(
        db.scalars(
            select(AgentActivityLog).order_by(
                AgentActivityLog.created_at.desc(), AgentActivityLog.id.desc()
            )
        )
    )


@router.post("/demo/reset")
def reset_demo_scenario(db: Session = Depends(get_db)):
    result = reset_demo_data(db)
    return {"status": "reset", "demo_mode": True, **result}
