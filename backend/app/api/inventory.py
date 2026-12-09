from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.inventory import InventoryItem
from app.schemas.supplier import InventoryOut, InventoryUpdate

router = APIRouter(tags=["Inventory"])


@router.get("/inventory", response_model=list[InventoryOut])
def list_inventory(db: Session = Depends(get_db)):
    return list(db.scalars(select(InventoryItem).order_by(InventoryItem.id)))


@router.patch("/inventory/{item_id}", response_model=InventoryOut)
def update_inventory(
    item_id: str, payload: InventoryUpdate, db: Session = Depends(get_db)
):
    item = db.get(InventoryItem, item_id)
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Inventory item '{item_id}' not found.",
        )

    if payload.available_units is not None:
        if payload.available_units < 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Available inventory units cannot be negative.",
            )
        item.available_units = payload.available_units

    if payload.reserved_units is not None:
        if payload.reserved_units < 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Reserved inventory units cannot be negative.",
            )
        item.reserved_units = payload.reserved_units

    item.version += 1
    item.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(item)
    return item
