from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator

SwarmStatusLiteral = Literal[
    "PENDING",
    "RUNNING",
    "COMPLETED",
    "FALLBACK",
    "FAILED",
    "NEEDS_HUMAN_REVIEW",
]

AgentSourceLiteral = Literal[
    "gemini_ai",
    "deterministic_logic",
    "deterministic_fallback",
    "simulated_data",
]


class SwarmRunCreateRequest(BaseModel):
    """Sanitized request body to trigger a six-agent swarm run."""

    model_config = ConfigDict(extra="forbid")

    operator_note: str | None = Field(default=None, max_length=500)

    @field_validator("operator_note")
    @classmethod
    def sanitize_note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class SwarmAgentDefinitionOut(BaseModel):
    step_order: int
    agent_id: str
    agent_name: str
    role: str
    depends_on: list[str]
    responsibilities: list[str]
    uses_gemini: bool
    latest_status: SwarmStatusLiteral | None = None
    latest_run_id: str | None = None


class SwarmAgentExecutionOut(BaseModel):
    step_order: int
    agent_id: str
    agent_name: str
    depends_on: list[str]
    status: SwarmStatusLiteral
    source: AgentSourceLiteral
    duration_ms: int
    summary: str
    output: dict[str, Any]
    error_message: str | None
    started_at: datetime | None
    completed_at: datetime | None


class ProposedDispatchPlanItem(BaseModel):
    supply_item_id: str
    supply_name: str
    supplier_id: str
    category: str
    requested_quantity: int
    validated_quantity: int
    available_stock: int
    vehicle_id: str | None
    vehicle_call_sign: str | None
    route_id: str | None
    route_name: str | None
    feasible: bool
    status: str
    traceable_reason: str


class ConsolidatedResponsePlanOut(BaseModel):
    incident_id: str
    incident_title: str
    location_id: str
    location_name: str
    overall_status: SwarmStatusLiteral
    feasible: bool
    requires_human_approval: bool = True
    is_demo_data: bool = True
    used_gemini_ai: bool
    location_priority_ranking: list[dict[str, Any]]
    proposed_dispatches: list[ProposedDispatchPlanItem]
    shortages: list[str]
    conflicts_and_blockers: list[str]
    weather_and_hazard_notes: list[str]
    uncertainties: list[str]
    recommended_actions: list[str]


class SwarmRunOut(BaseModel):
    id: str
    incident_id: str
    status: SwarmStatusLiteral
    current_step: int
    operator_note: str | None
    used_gemini_ai: bool
    requires_human_approval: bool
    error_message: str | None
    duration_ms: int
    started_at: datetime
    completed_at: datetime | None
    is_demo: bool


class SwarmRunDetailOut(SwarmRunOut):
    agents: list[SwarmAgentExecutionOut]
    shared_state: dict[str, Any]
    final_plan: ConsolidatedResponsePlanOut | None
