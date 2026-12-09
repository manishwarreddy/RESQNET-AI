from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.agent_log import AgentActivityLog
from app.models.incident import AffectedLocation, Incident
from app.schemas.incident import (
    AffectedLocationOut,
    IncidentCreate,
    IncidentOut,
    IncidentUpdate,
)
from app.services.allocation import validate_incident_status_transition

router = APIRouter(tags=["Incidents & Locations"])


@router.get("/locations", response_model=list[AffectedLocationOut])
def list_locations(db: Session = Depends(get_db)):
    return list(db.scalars(select(AffectedLocation).order_by(AffectedLocation.id)))


@router.get("/incidents", response_model=list[IncidentOut])
def list_incidents(db: Session = Depends(get_db)):
    return list(
        db.scalars(select(Incident).order_by(Incident.reported_at.desc(), Incident.id))
    )


@router.post("/incidents", response_model=IncidentOut, status_code=status.HTTP_201_CREATED)
def create_incident(payload: IncidentCreate, db: Session = Depends(get_db)):
    location = db.get(AffectedLocation, payload.location_id)
    if not location:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Affected location '{payload.location_id}' not found.",
        )

    count = db.scalar(select(func.count()).select_from(Incident)) or 0
    num = 201 + count
    while db.get(Incident, f"INC-{num}") is not None:
        num += 1
    incident_id = f"INC-{num}"

    title = (
        payload.title
        if payload.title.endswith("(DEMO)")
        else f"{payload.title} (DEMO)"
    )
    now = datetime.now(timezone.utc)
    incident = Incident(
        id=incident_id,
        title=title,
        location_id=payload.location_id,
        severity=payload.severity,
        status="active",
        reported_at=now,
        affected_people=payload.affected_people,
        required_category=payload.required_category,
        required_units=payload.required_units,
        allocated_units=0,
        description=payload.description,
        is_demo=True,
        created_at=now,
        updated_at=now,
    )
    db.add(incident)
    db.flush()
    db.add(
        AgentActivityLog(
            agent_id="AGT-HAZARD",
            agent_name="Weather & Hazard Monitor Agent",
            category="incident",
            severity=payload.severity,
            title=f"New Incident Logged: {incident_id} (DEMO)",
            detail=f"{title} at {location.name}.",
            incident_id=incident_id,
            execution_mode="deterministic_local",
            is_demo=True,
            created_at=now,
            updated_at=now,
        )
    )
    db.commit()
    db.refresh(incident)
    return incident


@router.get("/incidents/{incident_id}", response_model=IncidentOut)
def get_incident(incident_id: str, db: Session = Depends(get_db)):
    incident = db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident '{incident_id}' not found.",
        )
    return incident


@router.patch("/incidents/{incident_id}", response_model=IncidentOut)
def update_incident(
    incident_id: str, payload: IncidentUpdate, db: Session = Depends(get_db)
):
    incident = db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident '{incident_id}' not found.",
        )

    now = datetime.now(timezone.utc)

    if payload.status is not None:
        validate_incident_status_transition(incident.status, payload.status)
        incident.status = payload.status
        db.add(
            AgentActivityLog(
                agent_id="AGT-ALLOCATOR",
                agent_name="Resource Allocation & Priority Agent",
                category="incident",
                severity="success" if payload.status == "contained" else "info",
                title=f"Incident {incident.id} Status -> {payload.status.upper()} (DEMO)",
                detail=f"{incident.title} updated to {payload.status}.",
                incident_id=incident.id,
                execution_mode="deterministic_local",
                is_demo=True,
                created_at=now,
                updated_at=now,
            )
        )

    if payload.severity is not None:
        incident.severity = payload.severity
    if payload.description is not None:
        incident.description = payload.description.strip()

    incident.updated_at = now
    db.commit()
    db.refresh(incident)
    return incident
