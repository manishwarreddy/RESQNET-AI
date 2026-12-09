from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


class AIRequestInput(BaseModel):
    """Sanitized optional request body for AI analysis or prioritization."""

    model_config = ConfigDict(extra="forbid")

    operator_note: str | None = Field(default=None, max_length=500)

    @field_validator("operator_note")
    @classmethod
    def sanitize_note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ResourceRequirement(BaseModel):
    category: Literal["Medical", "Water", "Food", "Shelter", "Power & Comms"]
    item_hint: str = Field(min_length=2, max_length=160)
    requested_quantity: int = Field(ge=1, le=100_000)
    unit_label: str = Field(min_length=1, max_length=32)
    rationale: str = Field(min_length=5, max_length=500)


class GeminiEmergencyAnalysis(BaseModel):
    """Structured JSON schema enforced for Gemini emergency analysis."""

    emergency_summary: str = Field(min_length=10, max_length=1000)
    risk_assessment: str = Field(min_length=10, max_length=1000)
    recommended_priority: Literal["critical", "high", "moderate", "low"]
    essential_resources: list[ResourceRequirement] = Field(min_length=1, max_length=6)
    reasoning_summary: str = Field(min_length=10, max_length=1200)
    uncertainties: list[str] = Field(min_length=1, max_length=8)
    recommended_next_actions: list[str] = Field(min_length=1, max_length=8)
    confidence_note: str = Field(min_length=5, max_length=400)


class PrioritizedSupplyItem(BaseModel):
    supply_item_id: str = Field(min_length=2, max_length=32)
    supplier_id: str = Field(min_length=2, max_length=32)
    supply_name: str = Field(min_length=2, max_length=180)
    suggested_quantity: int = Field(ge=1, le=100_000)
    rationale: str = Field(min_length=5, max_length=500)


class GeminiPrioritizationPlan(BaseModel):
    """Structured JSON schema enforced for Gemini resource prioritization."""

    location_priority_order: list[str] = Field(min_length=1, max_length=10)
    recommended_allocations: list[PrioritizedSupplyItem] = Field(min_length=1, max_length=8)
    allocation_rationale: str = Field(min_length=10, max_length=1200)
    potential_shortages: list[str] = Field(max_length=8)
    uncertainties: list[str] = Field(min_length=1, max_length=8)


class ValidatedAllocationRecommendation(BaseModel):
    """Deterministic backend validation outcome for an AI-suggested supply allocation."""

    supply_item_id: str
    supplier_id: str
    supply_name: str
    category: str
    ai_suggested_quantity: int
    validated_quantity: int
    available_stock: int
    recommended_vehicle_id: str | None
    recommended_vehicle_call_sign: str | None
    recommended_route_id: str | None
    recommended_route_name: str | None
    validation_status: Literal[
        "approved_for_human_review", "adjusted_to_constraints", "rejected_unsafe"
    ]
    validation_notes: list[str]
    rationale: str


class AIAnalysisResponse(BaseModel):
    record_id: int
    incident_id: str
    source: Literal["gemini_ai", "deterministic_fallback"]
    status: Literal["success", "fallback"]
    model_name: str
    fallback_reason: str | None
    latency_ms: int
    prompt_tokens: int
    response_tokens: int
    total_tokens: int
    deterministic_priority_score: int
    requires_human_approval: bool = True
    is_demo_data: bool = True
    analysis: GeminiEmergencyAnalysis
    created_at: datetime


class AIPrioritizationResponse(BaseModel):
    record_id: int
    incident_id: str
    source: Literal["gemini_ai", "deterministic_fallback"]
    status: Literal["success", "fallback"]
    model_name: str
    fallback_reason: str | None
    latency_ms: int
    prompt_tokens: int
    response_tokens: int
    total_tokens: int
    requires_human_approval: bool = True
    is_demo_data: bool = True
    location_priority_order: list[str]
    allocation_rationale: str
    potential_shortages: list[str]
    uncertainties: list[str]
    validated_recommendations: list[ValidatedAllocationRecommendation]
    created_at: datetime


class AIStatusOut(BaseModel):
    service: str = "Google Gemini API"
    configured: bool
    model: str
    timeout_seconds: float
    max_retries: int
    fallback_mode_active: bool
    sdk: str = "google-genai"


class AIHistoryItemOut(BaseModel):
    id: int
    incident_id: str
    operation_type: str
    source: str
    model_name: str
    status: str
    fallback_reason: str | None
    latency_ms: int
    total_tokens: int
    decision_summary: str
    requires_human_approval: bool
    created_at: datetime


class AIUsageStatsOut(BaseModel):
    total_requests: int
    gemini_success_count: int
    fallback_count: int
    total_prompt_tokens: int
    total_response_tokens: int
    total_tokens: int
    average_latency_ms: float
