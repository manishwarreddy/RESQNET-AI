import type {
  AffectedLocation,
  Incident,
  SeverityLevel,
  SupplyItem,
} from '@/types/emergency';

const SEVERITY_WEIGHTS: Record<SeverityLevel, number> = {
  critical: 45,
  high: 30,
  moderate: 18,
  low: 8,
};

export interface PriorityBreakdown {
  totalScore: number;
  severityPoints: number;
  populationPoints: number;
  vulnerabilityPoints: number;
  unmetDemandPoints: number;
}

/**
 * Deterministic emergency prioritization algorithm (0-100 scale).
 * Serves as the core scoring function and deterministic fallback when AI reasoning is unavailable.
 */
export function computePriorityScore(
  incident: Incident,
  location?: AffectedLocation
): PriorityBreakdown {
  const severityPoints = SEVERITY_WEIGHTS[incident.severity];
  const populationPoints = Math.min(20, Math.round(incident.affectedPeople / 250));
  const vulnerabilityPoints = location
    ? Math.min(20, Math.round(location.vulnerabilityScore * 2))
    : 10;

  const remainingUnits = Math.max(0, incident.requiredUnits - incident.allocatedUnits);
  const unmetRatio =
    incident.requiredUnits > 0 ? remainingUnits / incident.requiredUnits : 0;
  const unmetDemandPoints = Math.round(unmetRatio * 15);

  const totalScore = Math.min(
    100,
    severityPoints + populationPoints + vulnerabilityPoints + unmetDemandPoints
  );

  return {
    totalScore,
    severityPoints,
    populationPoints,
    vulnerabilityPoints,
    unmetDemandPoints,
  };
}

/**
 * Deterministically ranks active and responding incidents by descending priority score.
 */
export function rankIncidentsByPriority(
  incidents: Incident[],
  locations: AffectedLocation[]
): Array<{ incident: Incident; breakdown: PriorityBreakdown }> {
  const locationMap = new Map(locations.map((loc) => [loc.id, loc]));

  return [...incidents]
    .map((incident) => ({
      incident,
      breakdown: computePriorityScore(incident, locationMap.get(incident.locationId)),
    }))
    .sort((a, b) => {
      if (a.incident.status === 'contained' && b.incident.status !== 'contained') {
        return 1;
      }
      if (a.incident.status !== 'contained' && b.incident.status === 'contained') {
        return -1;
      }
      return b.breakdown.totalScore - a.breakdown.totalScore;
    });
}

export interface AllocationRecommendation {
  supplyItemId: string;
  supplierId: string;
  supplyName: string;
  recommendedUnits: number;
  estimatedWeightKg: number;
  estimatedVolumeM3: number;
}

/**
 * Deterministically recommends supplier stock to fulfill unmet incident supply demand.
 */
export function recommendAllocationForIncident(
  incident: Incident,
  supplyItems: SupplyItem[]
): AllocationRecommendation | null {
  const unmetUnits = Math.max(0, incident.requiredUnits - incident.allocatedUnits);
  if (unmetUnits <= 0) {
    return null;
  }

  const matching = supplyItems
    .filter(
      (item) =>
        item.category === incident.requiredCategory && item.availableUnits > 0
    )
    .sort((a, b) => b.availableUnits - a.availableUnits);

  const best = matching[0];
  if (!best) {
    return null;
  }

  const recommendedUnits = Math.min(unmetUnits, best.availableUnits);
  return {
    supplyItemId: best.id,
    supplierId: best.supplierId,
    supplyName: best.name,
    recommendedUnits,
    estimatedWeightKg: Number((recommendedUnits * best.unitWeightKg).toFixed(2)),
    estimatedVolumeM3: Number((recommendedUnits * best.unitVolumeM3).toFixed(2)),
  };
}
