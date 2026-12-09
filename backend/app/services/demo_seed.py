import json
from datetime import datetime, timezone
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.models.agent_log import AgentActivityLog
from app.models.ai_record import AIAnalysisRecord
from app.models.delivery import Delivery, RoadCorridor
from app.models.incident import AffectedLocation, Incident
from app.models.inventory import InventoryItem
from app.models.supplier import Supplier
from app.models.swarm import SwarmAgentExecution, SwarmRun
from app.models.vehicle import Vehicle


def _ts(iso_str: str) -> datetime:
    return datetime.fromisoformat(iso_str.replace("Z", "+00:00"))


def seed_demo_data(db: Session) -> dict[str, int]:
    """
    Idempotently seed the Phase 1 DEMO flood emergency scenario into SQLite.
    Safe to run on every server startup without creating duplicates.
    """
    inserted = 0

    locations = [
        AffectedLocation(
            id="LOC-01",
            name="Riverside Ward 4 (DEMO)",
            zone_code="ZONE-R4",
            lat=17.3728,
            lng=78.4986,
            flood_depth_meters=2.1,
            affected_population=4200,
            vulnerability_score=9,
            hazard_summary="Synthetic DEMO flood marker on Chaderghat / Musi South Bank, Hyderabad, Telangana: simulated levee breach & bridge closure.",
            is_demo=True,
        ),
        AffectedLocation(
            id="LOC-02",
            name="Eastport Harbor District (DEMO)",
            zone_code="ZONE-EH2",
            lat=17.3755,
            lng=78.5522,
            flood_depth_meters=1.4,
            affected_population=2850,
            vulnerability_score=8,
            hazard_summary="Synthetic DEMO flood marker on Nagole / Musi East Basin, Hyderabad, Telangana: simulated water pressure loss.",
            is_demo=True,
        ),
        AffectedLocation(
            id="LOC-03",
            name="Northbridge Valley (DEMO)",
            zone_code="ZONE-NV7",
            lat=17.431,
            lng=78.4635,
            flood_depth_meters=0.9,
            affected_population=1640,
            vulnerability_score=6,
            hazard_summary="Synthetic DEMO flood marker on Begumpet / Hussain Sagar Basin, Hyderabad, Telangana: simulated runoff over low crossings.",
            is_demo=True,
        ),
    ]
    for loc in locations:
        existing_loc = db.get(AffectedLocation, loc.id)
        if existing_loc is None:
            db.add(loc)
            inserted += 1
        elif existing_loc.is_demo and existing_loc.lng < 0:
            existing_loc.lat = loc.lat
            existing_loc.lng = loc.lng
            existing_loc.hazard_summary = loc.hazard_summary

    suppliers = [
        Supplier(
            id="SUP-01",
            name="Metro Medical Depot Alpha (DEMO)",
            district="Nampally Medical Axis · Hyderabad, Telangana (DEMO)",
            lat=17.3865,
            lng=78.472,
            operational_status="operational",
            lead_time_minutes=15,
            contact_channel="MED-OPS-01 (DEMO)",
            is_demo=True,
        ),
        Supplier(
            id="SUP-02",
            name="ClearStream Water & Sanitation Hub (DEMO)",
            district="Tolichowki–Golconda West · Hyderabad, Telangana (DEMO)",
            lat=17.394,
            lng=78.4235,
            operational_status="operational",
            lead_time_minutes=20,
            contact_channel="H2O-LOG-02 (DEMO)",
            is_demo=True,
        ),
        Supplier(
            id="SUP-03",
            name="Harbor Cold-Chain Food Bank (DEMO)",
            district="LB Nagar South Hub · Hyderabad, Telangana (DEMO)",
            lat=17.3515,
            lng=78.545,
            operational_status="operational",
            lead_time_minutes=25,
            contact_channel="FOOD-NET-03 (DEMO)",
            is_demo=True,
        ),
        Supplier(
            id="SUP-04",
            name="Central Shelter & Relief Logistics (DEMO)",
            district="Secunderabad Parade Staging · Telangana (DEMO)",
            lat=17.4345,
            lng=78.501,
            operational_status="operational",
            lead_time_minutes=18,
            contact_channel="SHLT-OPS-04 (DEMO)",
            is_demo=True,
        ),
        Supplier(
            id="SUP-05",
            name="GridGuard Power & Comms Supply (DEMO)",
            district="Jubilee–Madhapur Corridor · Hyderabad, Telangana (DEMO)",
            lat=17.424,
            lng=78.4215,
            operational_status="limited",
            lead_time_minutes=30,
            contact_channel="PWR-CMD-05 (DEMO)",
            is_demo=True,
        ),
    ]
    for sup in suppliers:
        existing_sup = db.get(Supplier, sup.id)
        if existing_sup is None:
            db.add(sup)
            inserted += 1
        elif existing_sup.is_demo and existing_sup.lng < 0:
            existing_sup.lat = sup.lat
            existing_sup.lng = sup.lng
            existing_sup.district = sup.district

    db.flush()

    items = [
        InventoryItem(
            id="ITM-01",
            name="Trauma & Flood Medical Kits (DEMO)",
            category="Medical",
            supplier_id="SUP-01",
            available_units=240,
            reserved_units=60,
            unit_label="kits",
            unit_weight_kg=8.5,
            unit_volume_m3=0.04,
            is_demo=True,
        ),
        InventoryItem(
            id="ITM-02",
            name="Cold-Chain Insulin & Vaccines Pack (DEMO)",
            category="Medical",
            supplier_id="SUP-01",
            available_units=120,
            reserved_units=20,
            unit_label="packs",
            unit_weight_kg=5.0,
            unit_volume_m3=0.03,
            is_demo=True,
        ),
        InventoryItem(
            id="ITM-03",
            name="Potable Water Pallets (1,000L) (DEMO)",
            category="Water",
            supplier_id="SUP-02",
            available_units=45,
            reserved_units=12,
            unit_label="pallets",
            unit_weight_kg=420.0,
            unit_volume_m3=1.2,
            is_demo=True,
        ),
        InventoryItem(
            id="ITM-04",
            name="Water Purification & Chlorine Units (DEMO)",
            category="Water",
            supplier_id="SUP-02",
            available_units=180,
            reserved_units=30,
            unit_label="units",
            unit_weight_kg=14.0,
            unit_volume_m3=0.08,
            is_demo=True,
        ),
        InventoryItem(
            id="ITM-05",
            name="Ready-to-Eat Emergency Rations (DEMO)",
            category="Food",
            supplier_id="SUP-03",
            available_units=650,
            reserved_units=150,
            unit_label="cases",
            unit_weight_kg=12.0,
            unit_volume_m3=0.05,
            is_demo=True,
        ),
        InventoryItem(
            id="ITM-06",
            name="Infant Nutrition & Formula Boxes (DEMO)",
            category="Food",
            supplier_id="SUP-03",
            available_units=190,
            reserved_units=25,
            unit_label="boxes",
            unit_weight_kg=7.5,
            unit_volume_m3=0.04,
            is_demo=True,
        ),
        InventoryItem(
            id="ITM-07",
            name="Thermal Blankets & Dry Bedding Packs (DEMO)",
            category="Shelter",
            supplier_id="SUP-04",
            available_units=520,
            reserved_units=80,
            unit_label="packs",
            unit_weight_kg=6.0,
            unit_volume_m3=0.06,
            is_demo=True,
        ),
        InventoryItem(
            id="ITM-08",
            name="Modular Family Relief Tents (DEMO)",
            category="Shelter",
            supplier_id="SUP-04",
            available_units=85,
            reserved_units=15,
            unit_label="tents",
            unit_weight_kg=42.0,
            unit_volume_m3=0.28,
            is_demo=True,
        ),
        InventoryItem(
            id="ITM-09",
            name="Portable 5kW Inverter Generators (DEMO)",
            category="Power & Comms",
            supplier_id="SUP-05",
            available_units=34,
            reserved_units=8,
            unit_label="units",
            unit_weight_kg=68.0,
            unit_volume_m3=0.35,
            is_demo=True,
        ),
        InventoryItem(
            id="ITM-10",
            name="VHF Emergency Mesh Radio Kits (DEMO)",
            category="Power & Comms",
            supplier_id="SUP-05",
            available_units=95,
            reserved_units=15,
            unit_label="kits",
            unit_weight_kg=4.5,
            unit_volume_m3=0.03,
            is_demo=True,
        ),
    ]
    for item in items:
        if db.get(InventoryItem, item.id) is None:
            db.add(item)
            inserted += 1

    vehicles = [
        Vehicle(
            id="VEH-01",
            call_sign="RESQ-HT-101 (DEMO)",
            vehicle_type="Heavy Flood Rescue Truck",
            status="available",
            max_weight_kg=5000.0,
            max_volume_m3=18.0,
            flood_clearance_meters=1.2,
            current_load_kg=0.0,
            base_supplier_id="SUP-02",
            lat=17.394,
            lng=78.4235,
            is_demo=True,
        ),
        Vehicle(
            id="VEH-02",
            call_sign="RESQ-HT-102 (DEMO)",
            vehicle_type="Heavy Flood Rescue Truck",
            status="en_route",
            max_weight_kg=5000.0,
            max_volume_m3=18.0,
            flood_clearance_meters=1.2,
            current_load_kg=2520.0,
            base_supplier_id="SUP-04",
            assigned_delivery_id="DEL-1002",
            lat=17.4035,
            lng=78.4998,
            is_demo=True,
        ),
        Vehicle(
            id="VEH-03",
            call_sign="RESQ-4X4-204 (DEMO)",
            vehicle_type="High-Clearance 4x4 Utility Van",
            status="available",
            max_weight_kg=1800.0,
            max_volume_m3=8.0,
            flood_clearance_meters=0.85,
            current_load_kg=0.0,
            base_supplier_id="SUP-01",
            lat=17.3865,
            lng=78.472,
            is_demo=True,
        ),
        Vehicle(
            id="VEH-04",
            call_sign="RESQ-4X4-205 (DEMO)",
            vehicle_type="High-Clearance 4x4 Utility Van",
            status="assigned",
            max_weight_kg=1800.0,
            max_volume_m3=8.0,
            flood_clearance_meters=0.85,
            current_load_kg=680.0,
            base_supplier_id="SUP-05",
            assigned_delivery_id="DEL-1001",
            lat=17.424,
            lng=78.4215,
            is_demo=True,
        ),
        Vehicle(
            id="VEH-05",
            call_sign="RESQ-AMP-301 (DEMO)",
            vehicle_type="Amphibious Relief Carrier",
            status="available",
            max_weight_kg=2600.0,
            max_volume_m3=10.0,
            flood_clearance_meters=2.5,
            current_load_kg=0.0,
            base_supplier_id="SUP-03",
            lat=17.3515,
            lng=78.545,
            is_demo=True,
        ),
        Vehicle(
            id="VEH-06",
            call_sign="RESQ-MED-402 (DEMO)",
            vehicle_type="Cold-Chain Medical Sprinter",
            status="maintenance",
            max_weight_kg=1400.0,
            max_volume_m3=6.0,
            flood_clearance_meters=0.55,
            current_load_kg=0.0,
            base_supplier_id="SUP-01",
            lat=17.385,
            lng=78.4705,
            is_demo=True,
        ),
    ]
    for veh in vehicles:
        existing_veh = db.get(Vehicle, veh.id)
        if existing_veh is None:
            db.add(veh)
            inserted += 1
        elif existing_veh.is_demo and existing_veh.lng < 0:
            existing_veh.lat = veh.lat
            existing_veh.lng = veh.lng

    corridors = [
        RoadCorridor(
            id="RTE-01",
            name="Musi Low-Level Causeway Direct (DEMO)",
            from_id="SUP-01",
            to_id="LOC-01",
            distance_km=4.8,
            estimated_minutes=12,
            status="blocked",
            min_clearance_meters=3.0,
            hazard_note="Simulated Musi low-level causeway submerged at 2.3m; structural inspection pending.",
            path_json=json.dumps([
                {"lat": 17.3865, "lng": 78.472},
                {"lat": 17.3762, "lng": 78.4858},
                {"lat": 17.3728, "lng": 78.4986},
            ]),
            is_demo=True,
        ),
        RoadCorridor(
            id="RTE-02",
            name="Tank Bund–Narayanguda Elevated Bypass (DEMO)",
            from_id="SUP-01",
            to_id="LOC-01",
            distance_km=8.6,
            estimated_minutes=22,
            status="passable",
            min_clearance_meters=0.3,
            hazard_note="Elevated Hyderabad corridor open for all emergency vehicles (DEMO).",
            path_json=json.dumps([
                {"lat": 17.3865, "lng": 78.472},
                {"lat": 17.406, "lng": 78.481},
                {"lat": 17.3945, "lng": 78.496},
                {"lat": 17.3728, "lng": 78.4986},
            ]),
            is_demo=True,
        ),
        RoadCorridor(
            id="RTE-03",
            name="Tolichowki–Mehdipatnam–Afzalgunj Corridor (DEMO)",
            from_id="SUP-02",
            to_id="LOC-01",
            distance_km=10.4,
            estimated_minutes=26,
            status="restricted",
            min_clearance_meters=0.8,
            hazard_note="Simulated standing water 0.55m near Musi junction; high-clearance vehicles only.",
            path_json=json.dumps([
                {"lat": 17.394, "lng": 78.4235},
                {"lat": 17.3948, "lng": 78.448},
                {"lat": 17.384, "lng": 78.4745},
                {"lat": 17.3728, "lng": 78.4986},
            ]),
            is_demo=True,
        ),
        RoadCorridor(
            id="RTE-04",
            name="Hussain Sagar North–Tarnaka–Uppal Ring (DEMO)",
            from_id="SUP-02",
            to_id="LOC-02",
            distance_km=19.2,
            estimated_minutes=40,
            status="passable",
            min_clearance_meters=0.4,
            hazard_note="Cleared northern Telangana outer ring; passable for relief fleet (DEMO).",
            path_json=json.dumps([
                {"lat": 17.394, "lng": 78.4235},
                {"lat": 17.422, "lng": 78.462},
                {"lat": 17.409, "lng": 78.518},
                {"lat": 17.3755, "lng": 78.5522},
            ]),
            is_demo=True,
        ),
        RoadCorridor(
            id="RTE-05",
            name="Musi East Low-Water Crossing (DEMO)",
            from_id="SUP-03",
            to_id="LOC-02",
            distance_km=7.4,
            estimated_minutes=19,
            status="blocked",
            min_clearance_meters=2.8,
            hazard_note="Simulated river overtopping across causeway; unsafe for wheeled transit.",
            path_json=json.dumps([
                {"lat": 17.3515, "lng": 78.545},
                {"lat": 17.3655, "lng": 78.5485},
                {"lat": 17.3755, "lng": 78.5522},
            ]),
            is_demo=True,
        ),
        RoadCorridor(
            id="RTE-06",
            name="Inner Ring East High-Clearance Route (DEMO)",
            from_id="SUP-03",
            to_id="LOC-02",
            distance_km=11.8,
            estimated_minutes=28,
            status="restricted",
            min_clearance_meters=1.0,
            hazard_note="Requires >= 1.0m flood clearance or amphibious capability (DEMO).",
            path_json=json.dumps([
                {"lat": 17.3515, "lng": 78.545},
                {"lat": 17.356, "lng": 78.562},
                {"lat": 17.3755, "lng": 78.5522},
            ]),
            is_demo=True,
        ),
        RoadCorridor(
            id="RTE-07",
            name="Secunderabad–Kachiguda Elevated Ridge (DEMO)",
            from_id="SUP-04",
            to_id="LOC-01",
            distance_km=4.1,
            estimated_minutes=14,
            status="passable",
            min_clearance_meters=0.3,
            hazard_note="Dry elevated arterial corridor through central Hyderabad (DEMO).",
            path_json=json.dumps([
                {"lat": 17.4345, "lng": 78.501},
                {"lat": 17.4075, "lng": 78.497},
                {"lat": 17.3905, "lng": 78.4985},
                {"lat": 17.3728, "lng": 78.4986},
            ]),
            is_demo=True,
        ),
        RoadCorridor(
            id="RTE-08",
            name="Paradise–Begumpet Overpass Corridor (DEMO)",
            from_id="SUP-04",
            to_id="LOC-03",
            distance_km=6.2,
            estimated_minutes=17,
            status="passable",
            min_clearance_meters=0.4,
            hazard_note="Begumpet overpass open with single-lane emergency escort (DEMO).",
            path_json=json.dumps([
                {"lat": 17.4345, "lng": 78.501},
                {"lat": 17.4405, "lng": 78.481},
                {"lat": 17.431, "lng": 78.4635},
            ]),
            is_demo=True,
        ),
        RoadCorridor(
            id="RTE-09",
            name="Jubilee–Panjagutta–Begumpet Arterial (DEMO)",
            from_id="SUP-05",
            to_id="LOC-03",
            distance_km=5.5,
            estimated_minutes=15,
            status="passable",
            min_clearance_meters=0.35,
            hazard_note="Open two-lane emergency corridor (DEMO).",
            path_json=json.dumps([
                {"lat": 17.424, "lng": 78.4215},
                {"lat": 17.4285, "lng": 78.444},
                {"lat": 17.431, "lng": 78.4635},
            ]),
            is_demo=True,
        ),
        RoadCorridor(
            id="RTE-10",
            name="Khairatabad–Lakdikapul–Chaderghat Link (DEMO)",
            from_id="SUP-05",
            to_id="LOC-01",
            distance_km=13.5,
            estimated_minutes=31,
            status="restricted",
            min_clearance_meters=0.8,
            hazard_note="Localized pooling near Lakdikapul interchange; 4x4 or heavy trucks cleared.",
            path_json=json.dumps([
                {"lat": 17.424, "lng": 78.4215},
                {"lat": 17.4105, "lng": 78.4585},
                {"lat": 17.392, "lng": 78.478},
                {"lat": 17.3728, "lng": 78.4986},
            ]),
            is_demo=True,
        ),
    ]
    for cor in corridors:
        existing_cor = db.get(RoadCorridor, cor.id)
        if existing_cor is None:
            db.add(cor)
            inserted += 1
        elif existing_cor.is_demo and '"-95.' in existing_cor.path_json:
            existing_cor.name = cor.name
            existing_cor.hazard_note = cor.hazard_note
            existing_cor.path_json = cor.path_json

    incidents = [
        Incident(
            id="INC-201",
            title="Riverside Clinic Emergency Oxygen & Trauma Depletion (DEMO)",
            location_id="LOC-01",
            severity="critical",
            status="active",
            reported_at=_ts("2026-12-09T09:15:00Z"),
            affected_people=4200,
            required_category="Medical",
            required_units=80,
            allocated_units=20,
            description="Riverside Ward 4 triage clinic surrounded by 2.1m floodwater; trauma & cold-chain medical supplies critically low.",
            is_demo=True,
        ),
        Incident(
            id="INC-202",
            title="Eastport Municipal Water Main Contamination (DEMO)",
            location_id="LOC-02",
            severity="critical",
            status="responding",
            reported_at=_ts("2026-12-09T09:42:00Z"),
            affected_people=2850,
            required_category="Water",
            required_units=12,
            allocated_units=6,
            description="Storm surge compromised Eastport pumping station; potable water pallets and purification units needed.",
            is_demo=True,
        ),
        Incident(
            id="INC-203",
            title="Northbridge Community Shelter Backup Power Failure (DEMO)",
            location_id="LOC-03",
            severity="high",
            status="responding",
            reported_at=_ts("2026-12-09T10:05:00Z"),
            affected_people=1640,
            required_category="Power & Comms",
            required_units=14,
            allocated_units=10,
            description="Primary generator offline at Northbridge High School evacuation shelter; inverter generators and VHF radios queued.",
            is_demo=True,
        ),
        Incident(
            id="INC-204",
            title="Riverside Ward 4 Evacuee Shelter Bedding & Food Need (DEMO)",
            location_id="LOC-01",
            severity="moderate",
            status="active",
            reported_at=_ts("2026-12-09T10:30:00Z"),
            affected_people=950,
            required_category="Shelter",
            required_units=120,
            allocated_units=60,
            description="Secondary shelter wing opened for displaced riverside families; dry blankets and modular tents requested.",
            is_demo=True,
        ),
    ]
    for inc in incidents:
        if db.get(Incident, inc.id) is None:
            db.add(inc)
            inserted += 1

    db.flush()

    deliveries = [
        Delivery(
            id="DEL-1001",
            incident_id="INC-203",
            location_id="LOC-03",
            supplier_id="SUP-05",
            supply_item_id="ITM-09",
            supply_name="Portable 5kW Inverter Generators (DEMO)",
            category="Power & Comms",
            quantity=10,
            total_weight_kg=680.0,
            total_volume_m3=3.5,
            vehicle_id="VEH-04",
            route_id="RTE-09",
            status="pending",
            priority_score=76,
            is_demo=True,
            created_at=_ts("2026-12-09T10:12:00Z"),
            updated_at=_ts("2026-12-09T10:12:00Z"),
        ),
        Delivery(
            id="DEL-1002",
            incident_id="INC-204",
            location_id="LOC-01",
            supplier_id="SUP-04",
            supply_item_id="ITM-08",
            supply_name="Modular Family Relief Tents (DEMO)",
            category="Shelter",
            quantity=60,
            total_weight_kg=2520.0,
            total_volume_m3=16.8,
            vehicle_id="VEH-02",
            route_id="RTE-07",
            status="in_transit",
            priority_score=68,
            is_demo=True,
            created_at=_ts("2026-12-09T10:38:00Z"),
            updated_at=_ts("2026-12-09T10:50:00Z"),
        ),
        Delivery(
            id="DEL-1003",
            incident_id="INC-201",
            location_id="LOC-01",
            supplier_id="SUP-01",
            supply_item_id="ITM-01",
            supply_name="Trauma & Flood Medical Kits (DEMO)",
            category="Medical",
            quantity=20,
            total_weight_kg=170.0,
            total_volume_m3=0.8,
            vehicle_id="VEH-03",
            route_id="RTE-02",
            status="delivered",
            priority_score=95,
            is_demo=True,
            created_at=_ts("2026-12-09T09:20:00Z"),
            updated_at=_ts("2026-12-09T09:58:00Z"),
        ),
    ]
    for dlv in deliveries:
        if db.get(Delivery, dlv.id) is None:
            db.add(dlv)
            inserted += 1

    if db.query(AgentActivityLog).count() == 0:
        logs = [
            AgentActivityLog(
                agent_id="AGT-HAZARD",
                agent_name="Weather & Hazard Monitor Agent",
                category="incident",
                severity="critical",
                title="Critical Incident Logged: Riverside Ward 4 (DEMO)",
                detail="Medical depletion alert raised for 4,200 affected residents.",
                incident_id="INC-201",
                execution_mode="deterministic_local",
                is_demo=True,
                created_at=_ts("2026-12-09T09:15:00Z"),
                updated_at=_ts("2026-12-09T09:15:00Z"),
            ),
            AgentActivityLog(
                agent_id="AGT-ROUTER",
                agent_name="Route Intelligence Agent",
                category="hazard",
                severity="high",
                title="Corridor RTE-01 Marked Blocked (DEMO)",
                detail="I-10 River Bridge submerged (2.3m); routing switched to Elevated North Loop.",
                incident_id="INC-201",
                execution_mode="deterministic_local",
                is_demo=True,
                created_at=_ts("2026-12-09T09:28:00Z"),
                updated_at=_ts("2026-12-09T09:28:00Z"),
            ),
            AgentActivityLog(
                agent_id="AGT-FLEET",
                agent_name="Fleet Dispatch Coordinator Agent",
                category="delivery",
                severity="success",
                title="Delivery DEL-1003 Completed (DEMO)",
                detail="20 Trauma & Flood Medical Kits delivered to Riverside Ward 4 via RTE-02.",
                incident_id="INC-201",
                execution_mode="deterministic_local",
                is_demo=True,
                created_at=_ts("2026-12-09T09:58:00Z"),
                updated_at=_ts("2026-12-09T09:58:00Z"),
            ),
            AgentActivityLog(
                agent_id="AGT-ALLOCATOR",
                agent_name="Resource Allocation & Priority Agent",
                category="allocation",
                severity="info",
                title="Generator Allocation Staged (DEMO)",
                detail="10 Portable 5kW Inverter Generators reserved at SUP-05 for Northbridge.",
                incident_id="INC-203",
                execution_mode="deterministic_local",
                is_demo=True,
                created_at=_ts("2026-12-09T10:12:00Z"),
                updated_at=_ts("2026-12-09T10:12:00Z"),
            ),
            AgentActivityLog(
                agent_id="AGT-FLEET",
                agent_name="Fleet Dispatch Coordinator Agent",
                category="dispatch",
                severity="info",
                title="RESQ-HT-102 En Route to Riverside (DEMO)",
                detail="60 Modular Family Relief Tents in transit along Midtown Ridgeway South.",
                incident_id="INC-204",
                execution_mode="deterministic_local",
                is_demo=True,
                created_at=_ts("2026-12-09T10:50:00Z"),
                updated_at=_ts("2026-12-09T10:50:00Z"),
            ),
        ]
        db.add_all(logs)
        inserted += len(logs)

    db.commit()
    return {"inserted": inserted}


def reset_demo_data(db: Session) -> dict[str, int]:
    """Reset all SQLite tables back to the baseline Phase 1 DEMO scenario."""
    db.execute(delete(SwarmAgentExecution))
    db.execute(delete(SwarmRun))
    db.execute(delete(AIAnalysisRecord))
    db.execute(delete(AgentActivityLog))
    db.execute(delete(Delivery))
    db.execute(delete(Incident))
    db.execute(delete(RoadCorridor))
    db.execute(delete(Vehicle))
    db.execute(delete(InventoryItem))
    db.execute(delete(Supplier))
    db.execute(delete(AffectedLocation))
    db.commit()
    result = seed_demo_data(db)
    db.add(
        AgentActivityLog(
            agent_id="AGT-SYSTEM",
            agent_name="Command Center Persistence Service",
            category="system",
            severity="info",
            title="DEMO Scenario Reset in SQLite (DEMO)",
            detail="All 3 locations, 5 suppliers, 6 vehicles, and deliveries restored.",
            execution_mode="deterministic_local",
            is_demo=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )
    )
    db.commit()
    return result
