import { describe, expect, it } from 'vitest';
import {
  DEMO_AFFECTED_LOCATIONS,
  DEMO_CORRIDORS,
  DEMO_INCIDENTS,
  DEMO_SUPPLY_ITEMS,
  DEMO_VEHICLES,
} from '@/data/demoFloodScenario';
import {
  computePriorityScore,
  rankIncidentsByPriority,
  recommendAllocationForIncident,
} from '@/domain/allocation';
import { evaluateCorridorSafety, findSafeRoutes } from '@/domain/routing';
import {
  validateIncidentDraft,
  validateSupplyAllocation,
  validateVehicleCapacity,
} from '@/domain/validation';

describe('RESQNET AI Deterministic Domain Logic', () => {
  it('scores critical high-population incidents higher than moderate incidents', () => {
    const critical = DEMO_INCIDENTS[0]!;
    const moderate = DEMO_INCIDENTS[3]!;
    const loc = DEMO_AFFECTED_LOCATIONS[0]!;

    const criticalScore = computePriorityScore(critical, loc).totalScore;
    const moderateScore = computePriorityScore(moderate, loc).totalScore;

    expect(criticalScore).toBeGreaterThan(moderateScore);

    const ranked = rankIncidentsByPriority(DEMO_INCIDENTS, DEMO_AFFECTED_LOCATIONS);
    expect(ranked[0]?.incident.id).toBe('INC-201');
  });

  it('validates inventory allocation quantities strictly against available stock', () => {
    const medicalItem = DEMO_SUPPLY_ITEMS[0]!;
    const activeIncident = DEMO_INCIDENTS[0]!;

    expect(validateSupplyAllocation(medicalItem, 10, activeIncident).valid).toBe(true);
    expect(validateSupplyAllocation(medicalItem, 0, activeIncident).valid).toBe(false);
    expect(validateSupplyAllocation(medicalItem, -5, activeIncident).valid).toBe(false);
    expect(
      validateSupplyAllocation(medicalItem, medicalItem.availableUnits + 1, activeIncident).valid
    ).toBe(false);
  });

  it('enforces vehicle weight, volume, and flood clearance constraints', () => {
    const van = DEMO_VEHICLES[2]!; // RESQ-4X4-204: 1800kg, 8m3, 0.85m clearance, available
    const maintenanceSprinter = DEMO_VEHICLES[5]!; // maintenance

    expect(validateVehicleCapacity(van, 1200, 5.0, 0.8).valid).toBe(true);
    expect(validateVehicleCapacity(van, 1900, 5.0, 0.5).valid).toBe(false);
    expect(validateVehicleCapacity(van, 500, 9.5, 0.5).valid).toBe(false);
    expect(validateVehicleCapacity(van, 500, 2.0, 1.2).valid).toBe(false);
    expect(validateVehicleCapacity(maintenanceSprinter, 200, 1.0, 0).valid).toBe(false);
  });

  it('strictly avoids blocked roads and respects restricted corridor clearance', () => {
    const blockedBridge = DEMO_CORRIDORS[0]!; // RTE-01 blocked
    const safeBypass = DEMO_CORRIDORS[1]!; // RTE-02 passable

    expect(evaluateCorridorSafety(blockedBridge, 2.5).isSafe).toBe(false);
    expect(evaluateCorridorSafety(safeBypass, 0.5).isSafe).toBe(true);

    const evaluated = findSafeRoutes(DEMO_CORRIDORS, 'SUP-01', 'LOC-01', 0.85);
    expect(evaluated[0]?.corridor.id).toBe('RTE-02');
    expect(evaluated[0]?.isSafe).toBe(true);
    expect(evaluated.find((e) => e.corridor.id === 'RTE-01')?.isSafe).toBe(false);
  });

  it('recommends matching supplier stock without exceeding demand or inventory', () => {
    const rec = recommendAllocationForIncident(DEMO_INCIDENTS[0]!, DEMO_SUPPLY_ITEMS);
    expect(rec).not.toBeNull();
    expect(rec?.supplierId).toBe('SUP-01');
    expect(rec?.recommendedUnits).toBe(60); // 80 required - 20 allocated
  });

  it('validates new incident drafts', () => {
    expect(
      validateIncidentDraft({
        title: 'Eastport Substation Flood',
        affectedPeople: 400,
        requiredUnits: 12,
        description: 'Water rising around backup substation perimeter.',
      }).valid
    ).toBe(true);

    expect(
      validateIncidentDraft({
        title: 'Bad',
        affectedPeople: 0,
        requiredUnits: -1,
        description: 'Short',
      }).valid
    ).toBe(false);
  });
});
