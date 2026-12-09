from datetime import datetime, timezone
from fastapi import APIRouter, Depends, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.supplier import Supplier
from app.schemas.supplier import SupplierCreate, SupplierOut

router = APIRouter(tags=["Suppliers"])


@router.get("/suppliers", response_model=list[SupplierOut])
def list_suppliers(db: Session = Depends(get_db)):
    return list(db.scalars(select(Supplier).order_by(Supplier.id)))


@router.post("/suppliers", response_model=SupplierOut, status_code=status.HTTP_201_CREATED)
def create_supplier(payload: SupplierCreate, db: Session = Depends(get_db)):
    count = db.scalar(select(func.count()).select_from(Supplier)) or 0
    num = 1 + count
    while db.get(Supplier, f"SUP-{num:02d}") is not None:
        num += 1
    supplier_id = f"SUP-{num:02d}"

    now = datetime.now(timezone.utc)
    supplier = Supplier(
        id=supplier_id,
        name=payload.name.strip(),
        district=payload.district.strip(),
        lat=payload.lat,
        lng=payload.lng,
        operational_status=payload.operational_status,
        lead_time_minutes=payload.lead_time_minutes,
        contact_channel=payload.contact_channel.strip(),
        is_demo=True,
        created_at=now,
        updated_at=now,
    )
    db.add(supplier)
    db.commit()
    db.refresh(supplier)
    return supplier
