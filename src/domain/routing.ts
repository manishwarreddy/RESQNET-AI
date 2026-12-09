import type { RoadCorridor } from '@/types/emergency';

export interface RouteEvaluation {
  corridor: RoadCorridor;
  isSafe: boolean;
  reason: string;
}

/**
 * Evaluates whether a road corridor is safe for a vehicle with the given flood clearance.
 * Strictly blocks any corridor marked 'blocked'.
 */
export function evaluateCorridorSafety(
  corridor: RoadCorridor,
  vehicleClearanceMeters: number
): RouteEvaluation {
  if (corridor.status === 'blocked') {
    return {
      corridor,
      isSafe: false,
      reason: `Blocked corridor: ${corridor.hazardNote}`,
    };
  }

  if (
    corridor.status === 'restricted' &&
    vehicleClearanceMeters < corridor.minClearanceMeters
  ) {
    return {
      corridor,
      isSafe: false,
      reason: `Requires ${corridor.minClearanceMeters}m flood clearance (vehicle has ${vehicleClearanceMeters}m).`,
    };
  }

  return {
    corridor,
    isSafe: true,
    reason:
      corridor.status === 'restricted'
        ? `Cleared for high-clearance transit (≥ ${corridor.minClearanceMeters}m).`
        : 'Clear primary route.',
  };
}

/**
 * Finds and ranks safe corridors connecting a supplier to an affected location,
 * excluding all blocked roads and clearance-incompatible segments.
 */
export function findSafeRoutes(
  corridors: RoadCorridor[],
  supplierId: string,
  locationId: string,
  vehicleClearanceMeters: number
): RouteEvaluation[] {
  const candidates = corridors.filter(
    (c) => c.fromId === supplierId && c.toId === locationId
  );

  return candidates
    .map((corridor) => evaluateCorridorSafety(corridor, vehicleClearanceMeters))
    .sort((a, b) => {
      if (a.isSafe !== b.isSafe) {
        return a.isSafe ? -1 : 1;
      }
      return a.corridor.estimatedMinutes - b.corridor.estimatedMinutes;
    });
}
