from fastapi import APIRouter, Body, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.ai_analysis import (
    analyze_incident,
    get_ai_history,
    get_ai_status,
    get_ai_usage_stats,
    prioritize_incident_resources,
)
from app.services.ai_schemas import (
    AIAnalysisResponse,
    AIHistoryItemOut,
    AIPrioritizationResponse,
    AIRequestInput,
    AIStatusOut,
    AIUsageStatsOut,
)
from app.services.gemini_service import GeminiService

router = APIRouter(prefix="/ai", tags=["Gemini AI Analysis & Prioritization"])


def get_gemini_service() -> GeminiService:
    return GeminiService()


@router.get("/status", response_model=AIStatusOut)
def ai_status(gemini_service: GeminiService = Depends(get_gemini_service)):
    return get_ai_status(gemini_service)


@router.get("/history", response_model=list[AIHistoryItemOut])
def ai_history(db: Session = Depends(get_db)):
    return get_ai_history(db)


@router.get("/usage", response_model=AIUsageStatsOut)
def ai_usage(db: Session = Depends(get_db)):
    return get_ai_usage_stats(db)


@router.post("/analyze/{incident_id}", response_model=AIAnalysisResponse)
def ai_analyze_incident(
    incident_id: str,
    payload: AIRequestInput | None = Body(default=None),
    db: Session = Depends(get_db),
    gemini_service: GeminiService = Depends(get_gemini_service),
):
    note = payload.operator_note if payload else None
    return analyze_incident(
        db=db,
        incident_id=incident_id,
        operator_note=note,
        gemini_service=gemini_service,
    )


@router.post("/prioritize/{incident_id}", response_model=AIPrioritizationResponse)
def ai_prioritize_incident(
    incident_id: str,
    payload: AIRequestInput | None = Body(default=None),
    db: Session = Depends(get_db),
    gemini_service: GeminiService = Depends(get_gemini_service),
):
    note = payload.operator_note if payload else None
    return prioritize_incident_resources(
        db=db,
        incident_id=incident_id,
        operator_note=note,
        gemini_service=gemini_service,
    )
