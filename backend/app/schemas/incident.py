from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator

SeverityLiteral = Literal["critical", "high", "moderate", "low"]
IncidentStatusLiteral = Literal["active", "responding", "contained"]
SupplyCategoryLiteral = Literal[
    "Medical", "Water", "Food", "Shelter", "Power & Comms"
]


class AffectedLocationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    zone_code: str
    lat: float
    lng: float
    flood_depth_meters: float
    affected_population: int
    vulnerability_score: int
    hazard_summary: str
    is_demo: bool
    created_at: datetime
    updated_at: datetime


class IncidentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=5, max_length=200)
    location_id: str = Field(min_length=2, max_length=32)
    severity: SeverityLiteral
    affected_people: int = Field(gt=0, le=10_000_000)
    required_category: SupplyCategoryLiteral
    required_units: int = Field(gt=0, le=1_000_000)
    description: str = Field(min_length=10, max_length=2000)

    @field_validator("title", "description")
    @classmethod
    def strip_non_empty(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class IncidentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: IncidentStatusLiteral | None = None
    severity: SeverityLiteral | None = None
    description: str | None = Field(default=None, min_length=10, max_length=2000)


class IncidentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    location_id: str
    severity: SeverityLiteral
    status: IncidentStatusLiteral
    reported_at: datetime
    affected_people: int
    required_category: SupplyCategoryLiteral
    required_units: int
    allocated_units: int
    description: str
    is_demo: bool
    created_at: datetime
    updated_at: datetime
