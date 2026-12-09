from datetime import datetime, timezone
from sqlalchemy import Boolean, CheckConstraint, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class AffectedLocation(Base):
    """Persisted simulated flood-affected location."""

    __tablename__ = "affected_locations"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    zone_code: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    flood_depth_meters: Mapped[float] = mapped_column(Float, nullable=False)
    affected_population: Mapped[int] = mapped_column(Integer, nullable=False)
    vulnerability_score: Mapped[int] = mapped_column(Integer, nullable=False)
    hazard_summary: Mapped[str] = mapped_column(Text, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class Incident(Base):
    """Persisted emergency incident record."""

    __tablename__ = "incidents"
    __table_args__ = (
        CheckConstraint("affected_people > 0", name="ck_incident_affected_people_positive"),
        CheckConstraint("required_units > 0", name="ck_incident_required_units_positive"),
        CheckConstraint("allocated_units >= 0", name="ck_incident_allocated_units_nonneg"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    location_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("affected_locations.id", ondelete="RESTRICT"), nullable=False
    )
    severity: Mapped[str] = mapped_column(String(24), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="active")
    reported_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    affected_people: Mapped[int] = mapped_column(Integer, nullable=False)
    required_category: Mapped[str] = mapped_column(String(48), nullable=False)
    required_units: Mapped[int] = mapped_column(Integer, nullable=False)
    allocated_units: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )
