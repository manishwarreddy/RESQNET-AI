from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class SupplierCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=3, max_length=160)
    district: str = Field(min_length=2, max_length=120)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    operational_status: Literal["operational", "limited"] = "operational"
    lead_time_minutes: int = Field(ge=0, le=1440)
    contact_channel: str = Field(min_length=3, max_length=80)


class SupplierOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    district: str
    lat: float
    lng: float
    operational_status: Literal["operational", "limited"]
    lead_time_minutes: int
    contact_channel: str
    is_demo: bool
    created_at: datetime
    updated_at: datetime


class InventoryUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    available_units: int | None = Field(default=None, ge=0, le=1_000_000)
    reserved_units: int | None = Field(default=None, ge=0, le=1_000_000)


class InventoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    category: str
    supplier_id: str
    available_units: int
    reserved_units: int
    unit_label: str
    unit_weight_kg: float
    unit_volume_m3: float
    version: int
    is_demo: bool
    created_at: datetime
    updated_at: datetime
