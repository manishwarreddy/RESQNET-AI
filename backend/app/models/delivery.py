from datetime import datetime, timezone
from sqlalchemy import Boolean, CheckConstraint, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class RoadCorridor(Base):
    """Persisted corridor connecting a supplier hub to an affected flood zone."""

    __tablename__ = "road_corridors"
    __table_args__ = (
        CheckConstraint("distance_km > 0", name="ck_corridor_distance_positive"),
        CheckConstraint("estimated_minutes > 0", name="ck_corridor_minutes_positive"),
        CheckConstraint("min_clearance_meters >= 0", name="ck_corridor_clearance_nonneg"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    from_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("suppliers.id", ondelete="RESTRICT"), nullable=False
    )
    to_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("affected_locations.id", ondelete="RESTRICT"), nullable=False
    )
    distance_km: Mapped[float] = mapped_column(Float, nullable=False)
    estimated_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    min_clearance_meters: Mapped[float] = mapped_column(Float, nullable=False)
    hazard_note: Mapped[str] = mapped_column(Text, nullable=False)
    path_json: Mapped[str] = mapped_column(Text, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class Delivery(Base):
    """Persisted relief supply delivery run."""

    __tablename__ = "deliveries"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_delivery_quantity_positive"),
        CheckConstraint("total_weight_kg > 0", name="ck_delivery_weight_positive"),
        CheckConstraint("total_volume_m3 > 0", name="ck_delivery_volume_positive"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    incident_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("incidents.id", ondelete="RESTRICT"), nullable=False
    )
    location_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("affected_locations.id", ondelete="RESTRICT"), nullable=False
    )
    supplier_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("suppliers.id", ondelete="RESTRICT"), nullable=False
    )
    supply_item_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("inventory.id", ondelete="RESTRICT"), nullable=False
    )
    supply_name: Mapped[str] = mapped_column(String(180), nullable=False)
    category: Mapped[str] = mapped_column(String(48), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    total_weight_kg: Mapped[float] = mapped_column(Float, nullable=False)
    total_volume_m3: Mapped[float] = mapped_column(Float, nullable=False)
    vehicle_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("vehicles.id", ondelete="RESTRICT"), nullable=False
    )
    route_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("road_corridors.id", ondelete="RESTRICT"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    priority_score: Mapped[int] = mapped_column(Integer, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )
