import type {
  Incident,
  SupplyItem,
  ValidationResult,
  Vehicle,
} from '@/types/emergency';

/**
 * Validates requested supply allocation quantity against available inventory and incident demand.
 */
export function validateSupplyAllocation(
  item: SupplyItem,
  requestedQuantity: number,
  incident?: Incident
): ValidationResult {
  const errors: string[] = [];

  if (!Number.isFinite(requestedQuantity) || !Number.isInteger(requestedQuantity)) {
    errors.push('Quantity must be a whole number.');
  } else if (requestedQuantity <= 0) {
    errors.push('Quantity must be greater than zero.');
  }

  if (requestedQuantity > item.availableUnits) {
    errors.push(
      `Requested ${requestedQuantity} ${item.unitLabel} exceeds available stock (${item.availableUnits} ${item.unitLabel}).`
    );
  }

  if (incident && incident.status === 'contained') {
    errors.push('Cannot allocate new supplies to a contained incident.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validates vehicle eligibility and cargo capacity constraints (weight, volume, and flood clearance).
 */
export function validateVehicleCapacity(
  vehicle: Vehicle,
  cargoWeightKg: number,
  cargoVolumeM3: number,
  requiredClearanceMeters = 0
): ValidationResult {
  const errors: string[] = [];

  if (vehicle.status !== 'available') {
    errors.push(
      `Vehicle ${vehicle.callSign} is currently "${vehicle.status.replace('_', ' ')}" and unavailable for new dispatch.`
    );
  }

  if (!Number.isFinite(cargoWeightKg) || cargoWeightKg <= 0) {
    errors.push('Cargo weight must be greater than 0 kg.');
  } else if (cargoWeightKg > vehicle.maxWeightKg) {
    errors.push(
      `Cargo weight (${cargoWeightKg.toFixed(1)} kg) exceeds ${vehicle.callSign} payload limit (${vehicle.maxWeightKg} kg).`
    );
  }

  if (!Number.isFinite(cargoVolumeM3) || cargoVolumeM3 <= 0) {
    errors.push('Cargo volume must be greater than 0 m³.');
  } else if (cargoVolumeM3 > vehicle.maxVolumeM3) {
    errors.push(
      `Cargo volume (${cargoVolumeM3.toFixed(2)} m³) exceeds ${vehicle.callSign} cargo volume (${vehicle.maxVolumeM3} m³).`
    );
  }

  if (vehicle.floodClearanceMeters < requiredClearanceMeters) {
    errors.push(
      `Vehicle ${vehicle.callSign} clearance (${vehicle.floodClearanceMeters}m) is below corridor requirement (${requiredClearanceMeters}m).`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validates new simulated incident report fields before adding to state.
 */
export function validateIncidentDraft(input: {
  title: string;
  affectedPeople: number;
  requiredUnits: number;
  description: string;
}): ValidationResult {
  const errors: string[] = [];

  if (input.title.trim().length < 5) {
    errors.push('Incident title must be at least 5 characters.');
  }
  if (!Number.isInteger(input.affectedPeople) || input.affectedPeople <= 0) {
    errors.push('Affected population must be a positive whole number.');
  }
  if (!Number.isInteger(input.requiredUnits) || input.requiredUnits <= 0) {
    errors.push('Required supply units must be a positive whole number.');
  }
  if (input.description.trim().length < 10) {
    errors.push('Situation description must be at least 10 characters.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
