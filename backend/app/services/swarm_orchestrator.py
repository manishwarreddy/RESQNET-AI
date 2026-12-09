from datetime import datetime, timezone
import json
import math
import time
from typing import Any, Callable

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.agent_log import AgentActivityLog
from app.models.delivery import RoadCorridor
from app.models.incident import AffectedLocation, Incident
from app.models.inventory import InventoryItem
from app.models.supplier import Supplier
from app.models.swarm import SwarmAgentExecution, SwarmRun
from app.models.vehicle import Vehicle
from app.services.ai_analysis import analyze_incident, prioritize_incident_resources
from app.services.allocation import compute_priority_score
from app.services.gemini_service import GeminiService
from app.services.routing import evaluate_corridor_safety
from app.services.swarm_schemas import (
    ConsolidatedResponsePlanOut,
    ProposedDispatchPlanItem,
    SwarmAgentDefinitionOut,
    SwarmAgentExecutionOut,
    SwarmRunDetailOut,
    SwarmRunOut,
)

# Explicitly labelled simulated flood-weather observation notes (never claimed as live telemetry)
SIMULATED_WEATHER_DEMO: dict[str, dict[str, str]] = {
    "LOC-01": {
        "simulated_rainfall_note": "Simulated monsoon runoff band (DEMO — not live radar).",
        "live_weather_status": "unknown (no live weather API connected)",
    },
    "LOC-02": {
        "simulated_rainfall_note": "Simulated coastal storm surge band (DEMO — not live tide gauge).",
        "live_weather_status": "unknown (no live weather API connected)",
    },
    "LOC-03": {
        "simulated_rainfall_note": "Simulated flash-flood watershed warning (DEMO — not live sensor).",
        "live_weather_status": "unknown (no live weather API connected)",
    },
}

AGENT_DEFINITIONS: list[dict[str, Any]] = [
    {
        "step_order": 1,
        "agent_id": "AGT-1-EMERGENCY",
        "agent_name": "Emergency Intelligence Agent",
        "role": "Incident Severity, Impact & Uncertainty Assessment",
        "depends_on": [],
        "responsibilities": [
            "Read target incident and affected location records from SQLite",
            "Invoke Gemini emergency analysis when configured (or deterministic fallback)",
            "Identify missing telemetry and operational uncertainties",
        ],
        "uses_gemini": True,
    },
    {
        "step_order": 2,
        "agent_id": "AGT-2-HAZARD",
        "agent_name": "Weather & Hazard Intelligence Agent",
        "role": "Simulated Flood Depth & Corridor Hazard Assessment",
        "depends_on": ["AGT-1-EMERGENCY"],
        "responsibilities": [
            "Evaluate database flood depth, vulnerability scores, and road hazards",
            "Label simulated weather context explicitly as DEMO (never live weather)",
            "Report missing live weather forecasts as unknown",
        ],
        "uses_gemini": False,
    },
    {
        "step_order": 3,
        "agent_id": "AGT-3-SUPPLY",
        "agent_name": "Supply Intelligence Agent",
        "role": "Supplier Proximity, Stock Availability & Shortfall Analysis",
        "depends_on": ["AGT-1-EMERGENCY", "AGT-2-HAZARD"],
        "responsibilities": [
            "Inspect real supplier and inventory rows in SQLite",
            "Estimate proximity from DEMO coordinates and verify available stock",
            "Compute unmet demand and potential supply shortages",
        ],
        "uses_gemini": False,
    },
    {
        "step_order": 4,
        "agent_id": "AGT-4-PRIORITY",
        "agent_name": "Priority & Allocation Agent",
        "role": "Multi-Location Prioritization & Constrained Supply Allocation",
        "depends_on": ["AGT-1-EMERGENCY", "AGT-2-HAZARD", "AGT-3-SUPPLY"],
        "responsibilities": [
            "Explain priority ranking across affected locations",
            "Use Gemini prioritization when configured with deterministic stock capping",
            "Never allocate more units than suppliers hold in SQLite",
        ],
        "uses_gemini": True,
    },
    {
        "step_order": 5,
        "agent_id": "AGT-5-ROUTE",
        "agent_name": "Route Intelligence Agent",
        "role": "Blocked-Road Rejection & Vehicle Capacity Matching",
        "depends_on": ["AGT-2-HAZARD", "AGT-3-SUPPLY", "AGT-4-PRIORITY"],
        "responsibilities": [
            "Reject blocked corridors and verify flood clearance on restricted routes",
            "Validate available vehicles against cargo weight (kg) and volume (m3)",
            "Report live traffic and GPS feeds as unknown when unconnected",
        ],
        "uses_gemini": False,
    },
    {
        "step_order": 6,
        "agent_id": "AGT-6-LOGISTICS",
        "agent_name": "Logistics & Verification Agent",
        "role": "End-to-End Feasibility Verification & Consolidated Response Plan",
        "depends_on": [
            "AGT-1-EMERGENCY",
            "AGT-2-HAZARD",
            "AGT-3-SUPPLY",
            "AGT-4-PRIORITY",
            "AGT-5-ROUTE",
        ],
        "responsibilities": [
            "Verify supply, vehicle, and safe-route feasibility across all upstream outputs",
            "Flag conflicts, shortages, or blocked corridors requiring intervention",
            "Produce consolidated plan requiring explicit human dispatch approval",
        ],
        "uses_gemini": False,
    },
]


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(a)), 2)


def _next_run_id(db: Session) -> str:
    count = db.scalar(select(func.count()).select_from(SwarmRun)) or 0
    num = 1001 + count
    while db.get(SwarmRun, f"SWARM-{num}") is not None:
        num += 1
    return f"SWARM-{num}"


class SwarmOrchestrator:
    """Coordinates the six specialized emergency agents over one shared SQLite-backed state."""

    def __init__(self, gemini_service: GeminiService | None = None) -> None:
        self.gemini_service = gemini_service or GeminiService()

    def step_1_emergency_intelligence(
        self, db: Session, shared_state: dict[str, Any], operator_note: str | None
    ) -> tuple[str, str, str, dict[str, Any]]:
        incident_id: str = shared_state["incident_id"]
        analysis_resp = analyze_incident(
            db=db,
            incident_id=incident_id,
            operator_note=operator_note,
            gemini_service=self.gemini_service,
        )
        assessment = {
            "source": analysis_resp.source,
            "model_name": analysis_resp.model_name,
            "fallback_reason": analysis_resp.fallback_reason,
            "deterministic_priority_score": analysis_resp.deterministic_priority_score,
            "recommended_priority": analysis_resp.analysis.recommended_priority,
            "emergency_summary": analysis_resp.analysis.emergency_summary,
            "risk_assessment": analysis_resp.analysis.risk_assessment,
            "uncertainties": analysis_resp.analysis.uncertainties,
            "recommended_next_actions": analysis_resp.analysis.recommended_next_actions,
        }
        shared_state["emergency_assessment"] = assessment
        if analysis_resp.source == "gemini_ai":
            shared_state["used_gemini_ai"] = True

        agent_status = (
            "COMPLETED" if analysis_resp.source == "gemini_ai" else "FALLBACK"
        )
        return (
            agent_status,
            analysis_resp.source,
            analysis_resp.analysis.emergency_summary,
            assessment,
        )

    def step_2_weather_hazard(
        self, db: Session, shared_state: dict[str, Any]
    ) -> tuple[str, str, str, dict[str, Any]]:
        target_location_id: str = shared_state["location_id"]
        locations = list(db.scalars(select(AffectedLocation).order_by(AffectedLocation.id)))
        corridors = list(db.scalars(select(RoadCorridor).order_by(RoadCorridor.id)))

        blocked_ids = [c.id for c in corridors if c.status == "blocked"]
        restricted_ids = [c.id for c in corridors if c.status == "restricted"]
        target_loc = next((l for l in locations if l.id == target_location_id), None)

        sim_weather = SIMULATED_WEATHER_DEMO.get(
            target_location_id,
            {
                "simulated_rainfall_note": "No simulated rainfall bulletin on record (DEMO).",
                "live_weather_status": "unknown (no live weather API connected)",
            },
        )

        zones_at_risk = [
            {
                "location_id": loc.id,
                "name": loc.name,
                "flood_depth_meters": loc.flood_depth_meters,
                "vulnerability_score": loc.vulnerability_score,
                "hazard_summary": loc.hazard_summary,
                "simulated_weather": SIMULATED_WEATHER_DEMO.get(loc.id, sim_weather),
            }
            for loc in locations
        ]

        safety_warnings: list[str] = []
        if target_loc and target_loc.flood_depth_meters >= 1.5:
            safety_warnings.append(
                f"High floodwater depth ({target_loc.flood_depth_meters}m) at {target_loc.name} — high-clearance or amphibious units required."
            )
        if blocked_ids:
            safety_warnings.append(
                f"{len(blocked_ids)} corridor(s) blocked ({', '.join(blocked_ids)}); Route Agent must exclude them."
            )

        hazard_output = {
            "live_weather_feed": "unknown (no live weather API connected)",
            "data_classification": "SIMULATED_DEMO_DATABASE",
            "target_location_hazard": target_loc.hazard_summary if target_loc else "Unknown",
            "simulated_weather_note": sim_weather["simulated_rainfall_note"],
            "zones_at_risk": zones_at_risk,
            "blocked_corridor_ids": blocked_ids,
            "restricted_corridor_ids": restricted_ids,
            "safety_warnings": safety_warnings,
        }
        shared_state["hazard_assessment"] = hazard_output

        summary = (
            f"Evaluated {len(locations)} DEMO zones; {len(blocked_ids)} blocked corridor(s), "
            f"{len(restricted_ids)} restricted. Live weather: unknown."
        )
        return ("COMPLETED", "simulated_data", summary, hazard_output)

    def step_3_supply_intelligence(
        self, db: Session, shared_state: dict[str, Any]
    ) -> tuple[str, str, str, dict[str, Any]]:
        incident = db.get(Incident, shared_state["incident_id"])
        target_loc = db.get(AffectedLocation, shared_state["location_id"])
        if not incident:
            raise ValueError(f"Incident {shared_state['incident_id']} missing during supply check.")

        suppliers = {s.id: s for s in db.scalars(select(Supplier))}
        all_items = list(db.scalars(select(InventoryItem).order_by(InventoryItem.id)))

        unmet_demand = max(0, incident.required_units - incident.allocated_units)
        matching_items = [
            i for i in all_items if i.category == incident.required_category
        ]

        candidates: list[dict[str, Any]] = []
        total_available = 0
        for item in matching_items:
            sup = suppliers.get(item.supplier_id)
            dist_km = (
                _haversine_km(sup.lat, sup.lng, target_loc.lat, target_loc.lng)
                if sup and target_loc
                else None
            )
            total_available += item.available_units
            candidates.append(
                {
                    "supply_item_id": item.id,
                    "supply_name": item.name,
                    "supplier_id": item.supplier_id,
                    "supplier_name": sup.name if sup else item.supplier_id,
                    "available_units": item.available_units,
                    "reserved_units": item.reserved_units,
                    "unit_label": item.unit_label,
                    "unit_weight_kg": item.unit_weight_kg,
                    "unit_volume_m3": item.unit_volume_m3,
                    "estimated_distance_km_demo": dist_km,
                }
            )

        candidates.sort(
            key=lambda c: (-c["available_units"], c["estimated_distance_km_demo"] or 9999)
        )
        shortfall = max(0, unmet_demand - total_available)
        shortages: list[str] = []
        if total_available == 0:
            shortages.append(
                f"Zero available stock in '{incident.required_category}' across all 5 suppliers."
            )
        elif shortfall > 0:
            shortages.append(
                f"Category '{incident.required_category}' short by {shortfall} unit(s) (unmet={unmet_demand}, available={total_available})."
            )

        supply_output = {
            "required_category": incident.required_category,
            "unmet_demand_units": unmet_demand,
            "total_available_matching_units": total_available,
            "shortfall_units": shortfall,
            "shortages": shortages,
            "candidate_items": candidates,
        }
        shared_state["supply_intelligence"] = supply_output

        status_str = "NEEDS_HUMAN_REVIEW" if total_available == 0 else "COMPLETED"
        summary = (
            f"Found {total_available} available '{incident.required_category}' units across "
            f"{len(candidates)} catalog item(s); unmet demand={unmet_demand}, shortfall={shortfall}."
        )
        return (status_str, "deterministic_logic", summary, supply_output)

    def step_4_priority_allocation(
        self, db: Session, shared_state: dict[str, Any], operator_note: str | None
    ) -> tuple[str, str, str, dict[str, Any]]:
        incident_id: str = shared_state["incident_id"]
        locations = list(db.scalars(select(AffectedLocation).order_by(AffectedLocation.id)))
        incidents = list(db.scalars(select(Incident)))
        loc_map = {l.id: l for l in locations}

        # Deterministic explanation per affected location
        location_ranking: list[dict[str, Any]] = []
        for loc in locations:
            loc_incidents = [i for i in incidents if i.location_id == loc.id and i.status != "contained"]
            top_score = max(
                (compute_priority_score(i, loc) for i in loc_incidents), default=loc.vulnerability_score * 5
            )
            reason = (
                f"Flood depth {loc.flood_depth_meters}m, {loc.affected_population} residents affected, "
                f"vulnerability {loc.vulnerability_score}/10, {len(loc_incidents)} active incident(s)."
            )
            location_ranking.append(
                {
                    "location_id": loc.id,
                    "location_name": loc.name,
                    "priority_score": top_score,
                    "reason": reason,
                }
            )
        location_ranking.sort(key=lambda r: r["priority_score"], reverse=True)

        prio_resp = prioritize_incident_resources(
            db=db,
            incident_id=incident_id,
            operator_note=operator_note,
            gemini_service=self.gemini_service,
        )
        if prio_resp.source == "gemini_ai":
            shared_state["used_gemini_ai"] = True

        output = {
            "source": prio_resp.source,
            "model_name": prio_resp.model_name,
            "fallback_reason": prio_resp.fallback_reason,
            "location_priority_ranking": location_ranking,
            "allocation_rationale": prio_resp.allocation_rationale,
            "potential_shortages": prio_resp.potential_shortages,
            "validated_recommendations": [
                r.model_dump() for r in prio_resp.validated_recommendations
            ],
        }
        shared_state["priority_allocation"] = output

        agent_status = "COMPLETED" if prio_resp.source == "gemini_ai" else "FALLBACK"
        summary = (
            f"Ranked {len(location_ranking)} zones (top: {location_ranking[0]['location_name']}) and "
            f"produced {len(prio_resp.validated_recommendations)} validated allocation proposal(s)."
        )
        return (agent_status, prio_resp.source, summary, output)

    def step_5_route_intelligence(
        self, db: Session, shared_state: dict[str, Any]
    ) -> tuple[str, str, str, dict[str, Any]]:
        target_location_id: str = shared_state["location_id"]
        corridors = list(db.scalars(select(RoadCorridor).order_by(RoadCorridor.id)))
        vehicles = list(db.scalars(select(Vehicle).order_by(Vehicle.id)))
        items_by_id = {i.id: i for i in db.scalars(select(InventoryItem))}

        prio_recs: list[dict[str, Any]] = shared_state.get("priority_allocation", {}).get(
            "validated_recommendations", []
        )

        rejected_blocked = [
            {"route_id": c.id, "name": c.name, "hazard_note": c.hazard_note}
            for c in corridors
            if c.status == "blocked"
        ]

        checked_routes: list[dict[str, Any]] = []
        route_warnings: list[str] = []

        for rec in prio_recs:
            supplier_id = rec["supplier_id"]
            qty = rec["validated_quantity"]
            item = items_by_id.get(rec["supply_item_id"])
            supplier_corridors = [
                c
                for c in corridors
                if c.from_id == supplier_id and c.to_id == target_location_id
            ]

            if qty <= 0 or not item:
                checked_routes.append(
                    {
                        "supply_item_id": rec["supply_item_id"],
                        "feasible": False,
                        "reason": "; ".join(rec.get("validation_notes", []))
                        or "Zero validated quantity.",
                    }
                )
                continue

            weight_kg = round(qty * item.unit_weight_kg, 2)
            volume_m3 = round(qty * item.unit_volume_m3, 2)

            matched_pair = None
            for veh in vehicles:
                if veh.status != "available":
                    continue
                if weight_kg > veh.max_weight_kg or volume_m3 > veh.max_volume_m3:
                    continue
                for cor in sorted(supplier_corridors, key=lambda c: c.estimated_minutes):
                    safety = evaluate_corridor_safety(cor, veh.flood_clearance_meters)
                    if safety.is_safe:
                        matched_pair = (veh, cor, safety.reason)
                        break
                if matched_pair:
                    break

            if matched_pair:
                veh, cor, reason = matched_pair
                checked_routes.append(
                    {
                        "supply_item_id": item.id,
                        "supplier_id": supplier_id,
                        "vehicle_id": veh.id,
                        "vehicle_call_sign": veh.call_sign,
                        "route_id": cor.id,
                        "route_name": cor.name,
                        "estimated_minutes": cor.estimated_minutes,
                        "cargo_weight_kg": weight_kg,
                        "cargo_volume_m3": volume_m3,
                        "feasible": True,
                        "reason": reason,
                    }
                )
            else:
                msg = (
                    f"No safe non-blocked corridor + available capacity-compatible vehicle for "
                    f"{item.id} ({weight_kg} kg, {volume_m3} m3) from {supplier_id} to {target_location_id}."
                )
                route_warnings.append(msg)
                checked_routes.append(
                    {
                        "supply_item_id": item.id,
                        "supplier_id": supplier_id,
                        "feasible": False,
                        "reason": msg,
                    }
                )

        any_feasible = any(r.get("feasible") for r in checked_routes)
        route_output = {
            "traffic_and_gps_status": "unknown (no live traffic or GPS feed connected)",
            "rejected_blocked_routes": rejected_blocked,
            "checked_allocations": checked_routes,
            "route_warnings": route_warnings,
        }
        shared_state["route_intelligence"] = route_output

        status_str = "COMPLETED" if any_feasible else "NEEDS_HUMAN_REVIEW"
        summary = (
            f"Evaluated {len(checked_routes)} allocation route(s); rejected {len(rejected_blocked)} blocked corridor(s). "
            "Live traffic/GPS: unknown."
        )
        return (status_str, "deterministic_logic", summary, route_output)

    def step_6_logistics_verification(
        self, db: Session, shared_state: dict[str, Any]
    ) -> tuple[str, str, str, dict[str, Any]]:
        incident = db.get(Incident, shared_state["incident_id"])
        location = db.get(AffectedLocation, shared_state["location_id"])
        if not incident:
            raise ValueError("Incident disappeared before final logistics verification.")

        emergency = shared_state.get("emergency_assessment", {})
        hazard = shared_state.get("hazard_assessment", {})
        supply = shared_state.get("supply_intelligence", {})
        prio = shared_state.get("priority_allocation", {})
        route_info = shared_state.get("route_intelligence", {})

        route_by_item = {
            r["supply_item_id"]: r
            for r in route_info.get("checked_allocations", [])
            if "supply_item_id" in r
        }

        proposed_dispatches: list[ProposedDispatchPlanItem] = []
        blockers: list[str] = []

        if incident.status == "contained":
            blockers.append(
                f"Incident {incident.id} is marked CONTAINED — new supply dispatches are blocked."
            )

        for rec in prio.get("validated_recommendations", []):
            item_id = rec["supply_item_id"]
            r_check = route_by_item.get(item_id, {})
            is_feasible = (
                incident.status != "contained"
                and rec["validated_quantity"] > 0
                and bool(r_check.get("feasible"))
            )
            reason = (
                r_check.get("reason")
                or "; ".join(rec.get("validation_notes", []))
                or "Validated against stock, vehicle capacity, and route safety."
            )
            if not is_feasible:
                blockers.append(f"{item_id}: {reason}")

            proposed_dispatches.append(
                ProposedDispatchPlanItem(
                    supply_item_id=item_id,
                    supply_name=rec["supply_name"],
                    supplier_id=rec["supplier_id"],
                    category=rec["category"],
                    requested_quantity=rec["ai_suggested_quantity"],
                    validated_quantity=rec["validated_quantity"],
                    available_stock=rec["available_stock"],
                    vehicle_id=r_check.get("vehicle_id") or rec.get("recommended_vehicle_id"),
                    vehicle_call_sign=r_check.get("vehicle_call_sign")
                    or rec.get("recommended_vehicle_call_sign"),
                    route_id=r_check.get("route_id") or rec.get("recommended_route_id"),
                    route_name=r_check.get("route_name") or rec.get("recommended_route_name"),
                    feasible=is_feasible,
                    status="READY_FOR_HUMAN_APPROVAL" if is_feasible else "BLOCKED_OR_UNSAFE",
                    traceable_reason=reason,
                )
            )

        feasible_count = sum(1 for d in proposed_dispatches if d.feasible)
        overall_feasible = feasible_count > 0 and incident.status != "contained"
        plan_status = "COMPLETED" if overall_feasible else "NEEDS_HUMAN_REVIEW"

        shortages = list(
            dict.fromkeys(
                supply.get("shortages", []) + prio.get("potential_shortages", [])
            )
        )
        uncertainties = list(
            dict.fromkeys(
                emergency.get("uncertainties", [])
                + [
                    hazard.get("live_weather_feed", "Live weather unknown."),
                    route_info.get("traffic_and_gps_status", "Live traffic/GPS unknown."),
                ]
            )
        )

        recommended_actions = list(emergency.get("recommended_next_actions", []))
        if overall_feasible:
            recommended_actions.append(
                "Human dispatcher must review and manually create the approved dispatch on Delivery Tracking."
            )
        else:
            recommended_actions.append(
                "Human intervention required: resolve blocked corridors, vehicle availability, or stock shortages before dispatch."
            )

        plan = ConsolidatedResponsePlanOut(
            incident_id=incident.id,
            incident_title=incident.title,
            location_id=incident.location_id,
            location_name=location.name if location else incident.location_id,
            overall_status=plan_status,  # type: ignore[arg-type]
            feasible=overall_feasible,
            requires_human_approval=True,
            is_demo_data=True,
            used_gemini_ai=bool(shared_state.get("used_gemini_ai", False)),
            location_priority_ranking=prio.get("location_priority_ranking", []),
            proposed_dispatches=proposed_dispatches,
            shortages=shortages,
            conflicts_and_blockers=blockers,
            weather_and_hazard_notes=hazard.get("safety_warnings", []),
            uncertainties=uncertainties,
            recommended_actions=recommended_actions,
        )

        plan_dict = plan.model_dump()
        shared_state["final_plan"] = plan_dict

        summary = (
            f"Verified {feasible_count}/{len(proposed_dispatches)} feasible dispatch proposal(s); "
            f"status={plan_status}. Human approval required before dispatch."
        )
        return (plan_status, "deterministic_logic", summary, plan_dict)


def create_swarm_run(
    db: Session, incident_id: str, operator_note: str | None = None
) -> SwarmRun:
    """Create a persistent SwarmRun and 6 PENDING agent execution records."""
    incident = db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident '{incident_id}' not found.",
        )

    existing_active = db.scalar(
        select(SwarmRun).where(
            SwarmRun.incident_id == incident_id,
            SwarmRun.status.in_(["PENDING", "RUNNING"]),
        )
    )
    if existing_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Swarm run '{existing_active.id}' is already {existing_active.status} "
                f"for incident '{incident_id}'."
            ),
        )

    now = datetime.now(timezone.utc)
    run_id = _next_run_id(db)
    initial_shared_state = {
        "run_id": run_id,
        "incident_id": incident.id,
        "location_id": incident.location_id,
        "used_gemini_ai": False,
    }

    run = SwarmRun(
        id=run_id,
        incident_id=incident.id,
        status="PENDING",
        current_step=0,
        operator_note=operator_note,
        used_gemini_ai=False,
        requires_human_approval=True,
        shared_state_json=json.dumps(initial_shared_state),
        final_plan_json=None,
        error_message=None,
        duration_ms=0,
        started_at=now,
        completed_at=None,
        is_demo=True,
        created_at=now,
        updated_at=now,
    )
    db.add(run)
    db.flush()

    for defn in AGENT_DEFINITIONS:
        db.add(
            SwarmAgentExecution(
                run_id=run_id,
                step_order=defn["step_order"],
                agent_id=defn["agent_id"],
                agent_name=defn["agent_name"],
                depends_on_json=json.dumps(defn["depends_on"]),
                status="PENDING",
                source="deterministic_logic",
                duration_ms=0,
                summary="Queued in orchestration pipeline.",
                output_json="{}",
                error_message=None,
                created_at=now,
                updated_at=now,
            )
        )

    db.commit()
    db.refresh(run)
    return run


def execute_swarm_run(
    run_id: str,
    session_factory: Callable[[], Session],
    gemini_service: GeminiService | None = None,
    orchestrator: SwarmOrchestrator | None = None,
) -> None:
    """Execute the 6-agent dependency pipeline sequentially, persisting progress after each step."""
    orch = orchestrator or SwarmOrchestrator(gemini_service=gemini_service)
    overall_start = time.perf_counter()

    with session_factory() as db:
        run = db.get(SwarmRun, run_id)
        if not run:
            return
        run.status = "RUNNING"
        run.updated_at = datetime.now(timezone.utc)
        db.commit()
        shared_state: dict[str, Any] = json.loads(run.shared_state_json)
        operator_note = run.operator_note

    steps: list[
        tuple[int, Callable[[Session, dict[str, Any]], tuple[str, str, str, dict[str, Any]]]]
    ] = [
        (1, lambda db, st: orch.step_1_emergency_intelligence(db, st, operator_note)),
        (2, orch.step_2_weather_hazard),
        (3, orch.step_3_supply_intelligence),
        (4, lambda db, st: orch.step_4_priority_allocation(db, st, operator_note)),
        (5, orch.step_5_route_intelligence),
        (6, orch.step_6_logistics_verification),
    ]

    final_run_status = "COMPLETED"
    any_fallback = False
    needs_human_review = False
    failure_message: str | None = None

    for step_order, fn in steps:
        step_start = time.perf_counter()
        step_started_at = datetime.now(timezone.utc)

        with session_factory() as db:
            run = db.get(SwarmRun, run_id)
            agent_row = db.scalar(
                select(SwarmAgentExecution).where(
                    SwarmAgentExecution.run_id == run_id,
                    SwarmAgentExecution.step_order == step_order,
                )
            )
            if not run or not agent_row:
                return

            agent_row.status = "RUNNING"
            agent_row.started_at = step_started_at
            agent_row.updated_at = step_started_at
            run.current_step = step_order
            run.updated_at = step_started_at
            db.commit()

            try:
                step_status, source, summary, output = fn(db, shared_state)
                step_end = datetime.now(timezone.utc)
                step_ms = max(1, int((time.perf_counter() - step_start) * 1000))

                agent_row.status = step_status
                agent_row.source = source
                agent_row.summary = summary
                agent_row.output_json = json.dumps(output)
                agent_row.duration_ms = step_ms
                agent_row.completed_at = step_end
                agent_row.updated_at = step_end

                if step_status == "FALLBACK":
                    any_fallback = True
                if step_status == "NEEDS_HUMAN_REVIEW":
                    needs_human_review = True

                run.used_gemini_ai = bool(shared_state.get("used_gemini_ai", False))
                run.shared_state_json = json.dumps(shared_state)
                if "final_plan" in shared_state:
                    run.final_plan_json = json.dumps(shared_state["final_plan"])
                run.updated_at = step_end
                db.commit()

            except Exception as exc:
                db.rollback()
                step_end = datetime.now(timezone.utc)
                step_ms = max(1, int((time.perf_counter() - step_start) * 1000))
                safe_err = f"{type(exc).__name__}: {str(exc)[:200]}"

                agent_row = db.scalar(
                    select(SwarmAgentExecution).where(
                        SwarmAgentExecution.run_id == run_id,
                        SwarmAgentExecution.step_order == step_order,
                    )
                )
                run = db.get(SwarmRun, run_id)
                if agent_row:
                    agent_row.status = "FAILED"
                    agent_row.summary = "Agent execution failed; workflow halted safely."
                    agent_row.error_message = safe_err
                    agent_row.duration_ms = step_ms
                    agent_row.completed_at = step_end
                    agent_row.updated_at = step_end
                if run:
                    run.status = "FAILED"
                    run.error_message = f"Halted at step {step_order}: {safe_err}"
                    run.duration_ms = max(1, int((time.perf_counter() - overall_start) * 1000))
                    run.completed_at = step_end
                    run.updated_at = step_end
                    db.add(
                        AgentActivityLog(
                            agent_id=agent_row.agent_id if agent_row else "AGT-SWARM",
                            agent_name=agent_row.agent_name if agent_row else "Swarm Orchestrator",
                            category="system",
                            severity="critical",
                            title=f"Swarm Run {run_id} Failed at Step {step_order} (DEMO)",
                            detail=safe_err,
                            incident_id=run.incident_id,
                            execution_mode="deterministic_local",
                            is_demo=True,
                            created_at=step_end,
                            updated_at=step_end,
                        )
                    )
                db.commit()
                final_run_status = "FAILED"
                failure_message = safe_err
                break

    if final_run_status != "FAILED":
        if needs_human_review:
            final_run_status = "NEEDS_HUMAN_REVIEW"
        elif any_fallback:
            final_run_status = "FALLBACK"
        else:
            final_run_status = "COMPLETED"

        completed_at = datetime.now(timezone.utc)
        total_ms = max(1, int((time.perf_counter() - overall_start) * 1000))
        with session_factory() as db:
            run = db.get(SwarmRun, run_id)
            if run:
                run.status = final_run_status
                run.duration_ms = total_ms
                run.completed_at = completed_at
                run.updated_at = completed_at
                db.add(
                    AgentActivityLog(
                        agent_id="AGT-6-LOGISTICS",
                        agent_name="Swarm Orchestrator (6-Agent Pipeline)",
                        category="allocation",
                        severity="success" if final_run_status == "COMPLETED" else "high",
                        title=f"Swarm Run {run_id} -> {final_run_status} (DEMO)",
                        detail=(
                            f"Completed 6-agent orchestration for {run.incident_id} in {total_ms}ms. "
                            "Human approval required before dispatch."
                        ),
                        incident_id=run.incident_id,
                        execution_mode="gemini_ai" if run.used_gemini_ai else "deterministic_fallback",
                        is_demo=True,
                        created_at=completed_at,
                        updated_at=completed_at,
                    )
                )
                db.commit()
    elif failure_message:
        return


def to_swarm_run_out(run: SwarmRun) -> SwarmRunOut:
    return SwarmRunOut(
        id=run.id,
        incident_id=run.incident_id,
        status=run.status,  # type: ignore[arg-type]
        current_step=run.current_step,
        operator_note=run.operator_note,
        used_gemini_ai=run.used_gemini_ai,
        requires_human_approval=run.requires_human_approval,
        error_message=run.error_message,
        duration_ms=run.duration_ms,
        started_at=run.started_at,
        completed_at=run.completed_at,
        is_demo=run.is_demo,
    )


def to_swarm_run_detail(db: Session, run: SwarmRun) -> SwarmRunDetailOut:
    rows = list(
        db.scalars(
            select(SwarmAgentExecution)
            .where(SwarmAgentExecution.run_id == run.id)
            .order_by(SwarmAgentExecution.step_order)
        )
    )
    agents_out = [
        SwarmAgentExecutionOut(
            step_order=r.step_order,
            agent_id=r.agent_id,
            agent_name=r.agent_name,
            depends_on=json.loads(r.depends_on_json),
            status=r.status,  # type: ignore[arg-type]
            source=r.source,  # type: ignore[arg-type]
            duration_ms=r.duration_ms,
            summary=r.summary,
            output=json.loads(r.output_json),
            error_message=r.error_message,
            started_at=r.started_at,
            completed_at=r.completed_at,
        )
        for r in rows
    ]
    shared_state = json.loads(run.shared_state_json) if run.shared_state_json else {}
    final_plan = (
        ConsolidatedResponsePlanOut(**json.loads(run.final_plan_json))
        if run.final_plan_json
        else None
    )

    return SwarmRunDetailOut(
        **to_swarm_run_out(run).model_dump(),
        agents=agents_out,
        shared_state=shared_state,
        final_plan=final_plan,
    )


def list_agent_definitions_with_status(db: Session) -> list[SwarmAgentDefinitionOut]:
    latest_run = db.scalar(
        select(SwarmRun).order_by(SwarmRun.started_at.desc(), SwarmRun.id.desc()).limit(1)
    )
    latest_by_agent: dict[str, SwarmAgentExecution] = {}
    if latest_run:
        rows = db.scalars(
            select(SwarmAgentExecution).where(SwarmAgentExecution.run_id == latest_run.id)
        )
        latest_by_agent = {r.agent_id: r for r in rows}

    result: list[SwarmAgentDefinitionOut] = []
    for defn in AGENT_DEFINITIONS:
        latest_exec = latest_by_agent.get(defn["agent_id"])
        result.append(
            SwarmAgentDefinitionOut(
                step_order=defn["step_order"],
                agent_id=defn["agent_id"],
                agent_name=defn["agent_name"],
                role=defn["role"],
                depends_on=defn["depends_on"],
                responsibilities=defn["responsibilities"],
                uses_gemini=defn["uses_gemini"],
                latest_status=latest_exec.status if latest_exec else None,  # type: ignore[arg-type]
                latest_run_id=latest_run.id if latest_run else None,
            )
        )
    return result
