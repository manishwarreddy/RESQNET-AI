from datetime import datetime, timezone
from sqlalchemy import Boolean, CheckConstraint, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class InventoryItem(Base):
    """Persisted supplier inventory item with atomic stock reservation support."""

    __tablename__ = "inventory"
    __table_args__ = (
        CheckConstraint("available_units >= 0", name="ck_inventory_available_nonneg"),
        CheckConstraint("reserved_units >= 0", name="ck_inventory_reserved_nonneg"),
        CheckConstraint("unit_weight_kg > 0", name="ck_inventory_weight_positive"),
        CheckConstraint("unit_volume_m3 > 0", name="ck_inventory_volume_positive"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    category: Mapped[str] = mapped_column(String(48), nullable=False)
    supplier_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("suppliers.id", ondelete="RESTRICT"), nullable=False
    )
    available_units: Mapped[int] = mapped_column(Integer, nullable=False)
    reserved_units: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    unit_label: Mapped[str] = mapped_column(String(32), nullable=False)
    unit_weight_kg: Mapped[float] = mapped_column(Float, nullable=False)
    unit_volume_m3: Mapped[float] = mapped_column(Float, nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )
