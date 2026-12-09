from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

RoadStatusLiteral = Literal["passable", "restricted", "blocked"]
DeliveryStatusLiteral = Literal["pending", "dispatched", "in_transit", "delivered"]


class RoadCorridorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    from_id: str
    to_id: str
    distance_km: float
    estimated_minutes: int
    status: RoadStatusLiteral
    min_clearance_meters: float
    hazard_note: str
    path_json: str
    is_demo: bool
    created_at: datetime
    updated_at: datetime


class RoadCorridorUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: RoadStatusLiteral


class DeliveryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    incident_id: str = Field(min_length=2, max_length=32)
    supply_item_id: str = Field(min_length=2, max_length=32)
    quantity: int = Field(gt=0, le=1_000_000)
    vehicle_id: str = Field(min_length=2, max_length=32)
    route_id: str = Field(min_length=2, max_length=32)


class DeliveryUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: DeliveryStatusLiteral


class DeliveryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    incident_id: str
    location_id: str
    supplier_id: str
    supply_item_id: str
    supply_name: str
    category: str
    quantity: int
    total_weight_kg: float
    total_volume_m3: float
    vehicle_id: str
    route_id: str
    status: DeliveryStatusLiteral
    priority_score: int
    is_demo: bool
    created_at: datetime
    updated_at: datetime


class AgentActivityLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    agent_id: str
    agent_name: str
    category: str
    severity: str
    title: str
    detail: str
    incident_id: str | None
    execution_mode: str
    is_demo: bool
    created_at: datetime
    updated_at: datetime
