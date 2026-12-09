from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

VehicleStatusLiteral = Literal["available", "assigned", "en_route", "maintenance"]


class VehicleCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    call_sign: str = Field(min_length=3, max_length=80)
    vehicle_type: str = Field(min_length=3, max_length=120)
    max_weight_kg: float = Field(gt=0, le=100_000)
    max_volume_m3: float = Field(gt=0, le=500)
    flood_clearance_meters: float = Field(ge=0, le=10)
    base_supplier_id: str = Field(min_length=2, max_length=32)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class VehicleUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: VehicleStatusLiteral | None = None
    current_load_kg: float | None = Field(default=None, ge=0, le=100_000)


class VehicleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    call_sign: str
    vehicle_type: str
    status: VehicleStatusLiteral
    max_weight_kg: float
    max_volume_m3: float
    flood_clearance_meters: float
    current_load_kg: float
    base_supplier_id: str
    assigned_delivery_id: str | None
    lat: float
    lng: float
    is_demo: bool
    created_at: datetime
    updated_at: datetime
