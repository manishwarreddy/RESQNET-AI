from fastapi import APIRouter, BackgroundTasks, Body, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.ai import get_gemini_service
from app.database import SessionLocal, get_db
from app.models.swarm import SwarmRun
from app.services.gemini_service import GeminiService
from app.services.swarm_orchestrator import (
    create_swarm_run,
    execute_swarm_run,
    list_agent_definitions_with_status,
    to_swarm_run_detail,
    to_swarm_run_out,
)
from app.services.swarm_schemas import (
    SwarmAgentDefinitionOut,
    SwarmRunCreateRequest,
    SwarmRunDetailOut,
    SwarmRunOut,
)

router = APIRouter(prefix="/swarm", tags=["Multi-Agent Swarm Orchestration"])


def get_session_factory():
    return SessionLocal


@router.get("/agents", response_model=list[SwarmAgentDefinitionOut])
def get_swarm_agents(db: Session = Depends(get_db)):
    return list_agent_definitions_with_status(db)


@router.get("/runs", response_model=list[SwarmRunOut])
def list_swarm_runs(
    incident_id: str | None = Query(default=None, max_length=32),
    db: Session = Depends(get_db),
):
    stmt = select(SwarmRun).order_by(SwarmRun.started_at.desc(), SwarmRun.id.desc())
    if incident_id:
        stmt = stmt.where(SwarmRun.incident_id == incident_id)
    runs = list(db.scalars(stmt.limit(30)))
    return [to_swarm_run_out(r) for r in runs]


@router.get("/runs/{run_id}", response_model=SwarmRunDetailOut)
def get_swarm_run_detail(run_id: str, db: Session = Depends(get_db)):
    run = db.get(SwarmRun, run_id)
    if not run:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Swarm run '{run_id}' not found.",
        )
    return to_swarm_run_detail(db, run)


@router.post(
    "/run/{incident_id}",
    response_model=SwarmRunOut,
    status_code=status.HTTP_201_CREATED,
)
def trigger_swarm_run(
    incident_id: str,
    background_tasks: BackgroundTasks,
    payload: SwarmRunCreateRequest | None = Body(default=None),
    db: Session = Depends(get_db),
    session_factory=Depends(get_session_factory),
    gemini_service: GeminiService = Depends(get_gemini_service),
):
    note = payload.operator_note if payload else None
    run = create_swarm_run(db=db, incident_id=incident_id, operator_note=note)
    background_tasks.add_task(
        execute_swarm_run,
        run.id,
        session_factory,
        gemini_service,
    )
    return to_swarm_run_out(run)
