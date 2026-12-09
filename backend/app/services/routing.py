from dataclasses import dataclass
from app.models.delivery import RoadCorridor


@dataclass(frozen=True)
class CorridorSafetyResult:
    is_safe: bool
    reason: str


def evaluate_corridor_safety(
    corridor: RoadCorridor, vehicle_clearance_meters: float
) -> CorridorSafetyResult:
    """Evaluate corridor safety against flood blockage and vehicle clearance."""
    if corridor.status == "blocked":
        return CorridorSafetyResult(
            is_safe=False,
            reason=f"Blocked corridor: {corridor.hazard_note}",
        )

    if (
        corridor.status == "restricted"
        and vehicle_clearance_meters < corridor.min_clearance_meters
    ):
        return CorridorSafetyResult(
            is_safe=False,
            reason=(
                f"Corridor {corridor.id} requires {corridor.min_clearance_meters}m "
                f"flood clearance (vehicle has {vehicle_clearance_meters}m)."
            ),
        )

    return CorridorSafetyResult(
        is_safe=True,
        reason=(
            f"Cleared for high-clearance transit (>= {corridor.min_clearance_meters}m)."
            if corridor.status == "restricted"
            else "Clear primary route."
        ),
    )
