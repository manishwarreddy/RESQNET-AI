import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  DEMO_AFFECTED_LOCATIONS,
  DEMO_AGENT_MODULES,
  DEMO_CORRIDORS,
  DEMO_DELIVERIES,
  DEMO_INCIDENTS,
  DEMO_SUPPLIERS,
  DEMO_SUPPLY_ITEMS,
  DEMO_TIMELINE_EVENTS,
  DEMO_VEHICLES,
} from '@/data/demoFloodScenario';
import { computePriorityScore } from '@/domain/allocation';
import { evaluateCorridorSafety } from '@/domain/routing';
import {
  validateIncidentDraft,
  validateSupplyAllocation,
  validateVehicleCapacity,
} from '@/domain/validation';
import {
  ApiError,
  createDeliveryApi,
  createIncidentApi,
  fetchCommandCenterSnapshot,
  resetDemoApi,
  updateDeliveryStatusApi,
  updateIncidentStatusApi,
  updateRouteStatusApi,
  updateVehicleStatusApi,
} from '@/services/api';
import type {
  AffectedLocation,
  AgentModule,
  Delivery,
  DeliveryStatus,
  Incident,
  IncidentStatus,
  RoadCorridor,
  RoadStatus,
  SeverityLevel,
  Supplier,
  SupplyCategory,
  SupplyItem,
  TimelineEvent,
  Vehicle,
} from '@/types/emergency';

export interface ActionResult {
  ok: boolean;
  message: string;
}

export type ConnectionMode = 'loading' | 'backend_live' | 'offline_fallback';

export interface NewIncidentInput {
  title: string;
  locationId: string;
  severity: SeverityLevel;
  affectedPeople: number;
  requiredCategory: SupplyCategory;
  requiredUnits: number;
  description: string;
}

export interface DispatchInput {
  incidentId: string;
  supplyItemId: string;
  quantity: number;
  vehicleId: string;
  routeId: string;
}

interface EmergencyKpis {
  activeEmergencies: number;
  criticalIncidents: number;
  availableSupplies: number;
  activeVehicles: number;
  pendingDeliveries: number;
  completedDeliveries: number;
}

interface EmergencyContextValue {
  locations: AffectedLocation[];
  incidents: Incident[];
  suppliers: Supplier[];
  supplyItems: SupplyItem[];
  vehicles: Vehicle[];
  corridors: RoadCorridor[];
  deliveries: Delivery[];
  timelineEvents: TimelineEvent[];
  agents: AgentModule[];
  kpis: EmergencyKpis;
  isLoading: boolean;
  isSyncing: boolean;
  connectionMode: ConnectionMode;
  backendError: string | null;
  retryConnection: () => Promise<void>;
  addIncident: (input: NewIncidentInput) => Promise<ActionResult>;
  updateIncidentStatus: (
    incidentId: string,
    status: IncidentStatus
  ) => Promise<ActionResult>;
  createDispatch: (input: DispatchInput) => Promise<ActionResult>;
  advanceDeliveryStatus: (deliveryId: string) => Promise<ActionResult>;
  updateCorridorStatus: (
    corridorId: string,
    status: RoadStatus
  ) => Promise<ActionResult>;
  toggleVehicleMaintenance: (vehicleId: string) => Promise<ActionResult>;
  resetDemoScenario: () => Promise<ActionResult>;
}

const EmergencyContext = createContext<EmergencyContextValue | null>(null);

const NEXT_DELIVERY_STATUS: Record<DeliveryStatus, DeliveryStatus | null> = {
  pending: 'dispatched',
  dispatched: 'in_transit',
  in_transit: 'delivered',
  delivered: null,
};

function createEventId(): string {
  return `EVT-${Math.floor(1000 + Math.random() * 9000)}`;
}

export function EmergencyProvider({ children }: { children: React.ReactNode }) {
  const [locations, setLocations] = useState<AffectedLocation[]>(() => [
    ...DEMO_AFFECTED_LOCATIONS,
  ]);
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => [...DEMO_SUPPLIERS]);
  const [agents] = useState<AgentModule[]>(() => [...DEMO_AGENT_MODULES]);

  const [incidents, setIncidents] = useState<Incident[]>(() => [...DEMO_INCIDENTS]);
  const [supplyItems, setSupplyItems] = useState<SupplyItem[]>(() => [
    ...DEMO_SUPPLY_ITEMS,
  ]);
  const [vehicles, setVehicles] = useState<Vehicle[]>(() => [...DEMO_VEHICLES]);
  const [corridors, setCorridors] = useState<RoadCorridor[]>(() => [...DEMO_CORRIDORS]);
  const [deliveries, setDeliveries] = useState<Delivery[]>(() => [...DEMO_DELIVERIES]);
  const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>(() => [
    ...DEMO_TIMELINE_EVENTS,
  ]);

  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('loading');
  const [backendError, setBackendError] = useState<string | null>(null);

  const loadFromBackend = useCallback(async () => {
    setIsLoading(true);
    try {
      const snapshot = await fetchCommandCenterSnapshot();
      setLocations(snapshot.locations);
      setIncidents(snapshot.incidents);
      setSuppliers(snapshot.suppliers);
      setSupplyItems(snapshot.supplyItems);
      setVehicles(snapshot.vehicles);
      setCorridors(snapshot.corridors);
      setDeliveries(snapshot.deliveries);
      setTimelineEvents(snapshot.timelineEvents);
      setConnectionMode('backend_live');
      setBackendError(null);
    } catch (err) {
      const reason =
        err instanceof Error ? err.message : 'Unable to reach FastAPI backend.';
      setConnectionMode('offline_fallback');
      setBackendError(
        `Backend API unavailable (${reason}). Showing local deterministic DEMO fallback — changes are not persisted to SQLite.`
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFromBackend();
  }, [loadFromBackend]);

  const kpis = useMemo<EmergencyKpis>(() => {
    const activeEmergencies = incidents.filter((inc) => inc.status !== 'contained').length;
    const criticalIncidents = incidents.filter(
      (inc) => inc.severity === 'critical' && inc.status !== 'contained'
    ).length;
    const availableSupplies = supplyItems.reduce(
      (sum, item) => sum + item.availableUnits,
      0
    );
    const activeVehicles = vehicles.filter((v) => v.status !== 'maintenance').length;
    const pendingDeliveries = deliveries.filter((d) => d.status !== 'delivered').length;
    const completedDeliveries = deliveries.filter((d) => d.status === 'delivered').length;

    return {
      activeEmergencies,
      criticalIncidents,
      availableSupplies,
      activeVehicles,
      pendingDeliveries,
      completedDeliveries,
    };
  }, [incidents, supplyItems, vehicles, deliveries]);

  function pushTimelineEvent(event: Omit<TimelineEvent, 'id' | 'timestamp' | 'isDemo'>) {
    setTimelineEvents((prev) => [
      {
        ...event,
        id: createEventId(),
        timestamp: new Date().toISOString(),
        isDemo: true,
      },
      ...prev,
    ]);
  }

  async function addIncident(input: NewIncidentInput): Promise<ActionResult> {
    const validation = validateIncidentDraft(input);
    if (!validation.valid) {
      return { ok: false, message: validation.errors.join(' ') };
    }

    if (connectionMode === 'backend_live') {
      setIsSyncing(true);
      try {
        const created = await createIncidentApi(input);
        await loadFromBackend();
        return {
          ok: true,
          message: `Incident ${created.id} persisted to SQLite database.`,
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof ApiError
              ? err.message
              : 'Failed to create incident on backend.',
        };
      } finally {
        setIsSyncing(false);
      }
    }

    const location = locations.find((l) => l.id === input.locationId);
    if (!location) {
      return { ok: false, message: 'Selected affected location was not found.' };
    }

    const newId = `INC-${200 + incidents.length + 1}`;
    const newIncident: Incident = {
      id: newId,
      title: input.title.trim().endsWith('(DEMO)')
        ? input.title.trim()
        : `${input.title.trim()} (DEMO)`,
      locationId: input.locationId,
      severity: input.severity,
      status: 'active',
      reportedAt: new Date().toISOString(),
      affectedPeople: input.affectedPeople,
      requiredCategory: input.requiredCategory,
      requiredUnits: input.requiredUnits,
      allocatedUnits: 0,
      description: input.description.trim(),
      isDemo: true,
    };

    setIncidents((prev) => [newIncident, ...prev]);
    pushTimelineEvent({
      category: 'incident',
      severity: input.severity,
      title: `New Incident Logged: ${newId} (DEMO)`,
      detail: `${newIncident.title} at ${location.name}.`,
    });

    return {
      ok: true,
      message: `Incident ${newId} logged to offline fallback state.`,
    };
  }

  async function updateIncidentStatus(
    incidentId: string,
    status: IncidentStatus
  ): Promise<ActionResult> {
    if (connectionMode === 'backend_live') {
      setIsSyncing(true);
      try {
        await updateIncidentStatusApi(incidentId, status);
        await loadFromBackend();
        return {
          ok: true,
          message: `Incident ${incidentId} updated to ${status} in SQLite.`,
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof ApiError
              ? err.message
              : 'Failed to update incident status.',
        };
      } finally {
        setIsSyncing(false);
      }
    }

    const target = incidents.find((i) => i.id === incidentId);
    if (!target) {
      return { ok: false, message: `Incident ${incidentId} not found.` };
    }
    if (target.status === status) {
      return { ok: false, message: `Incident ${incidentId} is already ${status}.` };
    }

    setIncidents((prev) =>
      prev.map((inc) => (inc.id === incidentId ? { ...inc, status } : inc))
    );
    pushTimelineEvent({
      category: 'incident',
      severity: status === 'contained' ? 'success' : 'info',
      title: `Incident ${incidentId} Status -> ${status.toUpperCase()} (DEMO)`,
      detail: `${target.title} marked as ${status}.`,
    });

    return { ok: true, message: `Incident ${incidentId} updated to ${status}.` };
  }

  async function createDispatch(input: DispatchInput): Promise<ActionResult> {
    const incident = incidents.find((i) => i.id === input.incidentId);
    const supplyItem = supplyItems.find((s) => s.id === input.supplyItemId);
    const vehicle = vehicles.find((v) => v.id === input.vehicleId);
    const route = corridors.find((r) => r.id === input.routeId);

    if (!incident || !supplyItem || !vehicle || !route) {
      return {
        ok: false,
        message:
          'Invalid dispatch parameters: incident, supply item, vehicle, or route missing.',
      };
    }

    const supplyValidation = validateSupplyAllocation(
      supplyItem,
      input.quantity,
      incident
    );
    if (!supplyValidation.valid) {
      return { ok: false, message: supplyValidation.errors.join(' ') };
    }

    if (route.fromId !== supplyItem.supplierId || route.toId !== incident.locationId) {
      return {
        ok: false,
        message:
          'Selected route does not connect the chosen supplier to the incident location.',
      };
    }

    const routeSafety = evaluateCorridorSafety(route, vehicle.floodClearanceMeters);
    if (!routeSafety.isSafe) {
      return { ok: false, message: routeSafety.reason };
    }

    const totalWeightKg = Number((input.quantity * supplyItem.unitWeightKg).toFixed(2));
    const totalVolumeM3 = Number((input.quantity * supplyItem.unitVolumeM3).toFixed(2));
    const requiredClearance = route.status === 'restricted' ? route.minClearanceMeters : 0;

    const vehicleValidation = validateVehicleCapacity(
      vehicle,
      totalWeightKg,
      totalVolumeM3,
      requiredClearance
    );
    if (!vehicleValidation.valid) {
      return { ok: false, message: vehicleValidation.errors.join(' ') };
    }

    if (connectionMode === 'backend_live') {
      setIsSyncing(true);
      try {
        const created = await createDeliveryApi(input);
        await loadFromBackend();
        return {
          ok: true,
          message: `Dispatch ${created.id} validated and persisted to SQLite.`,
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof ApiError
              ? err.message
              : 'Failed to create dispatch on backend.',
        };
      } finally {
        setIsSyncing(false);
      }
    }

    const location = locations.find((l) => l.id === incident.locationId);
    const priorityScore = computePriorityScore(incident, location).totalScore;
    const deliveryId = `DEL-${1001 + deliveries.length}`;
    const now = new Date().toISOString();

    const newDelivery: Delivery = {
      id: deliveryId,
      incidentId: incident.id,
      locationId: incident.locationId,
      supplierId: supplyItem.supplierId,
      supplyItemId: supplyItem.id,
      supplyName: supplyItem.name,
      category: supplyItem.category,
      quantity: input.quantity,
      totalWeightKg,
      totalVolumeM3,
      vehicleId: vehicle.id,
      routeId: route.id,
      status: 'pending',
      priorityScore,
      createdAt: now,
      updatedAt: now,
      isDemo: true,
    };

    setSupplyItems((prev) =>
      prev.map((item) =>
        item.id === supplyItem.id
          ? {
              ...item,
              availableUnits: item.availableUnits - input.quantity,
              reservedUnits: item.reservedUnits + input.quantity,
            }
          : item
      )
    );

    setIncidents((prev) =>
      prev.map((inc) =>
        inc.id === incident.id
          ? {
              ...inc,
              allocatedUnits: inc.allocatedUnits + input.quantity,
              status: inc.status === 'active' ? 'responding' : inc.status,
            }
          : inc
      )
    );

    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicle.id
          ? {
              ...v,
              status: 'assigned',
              currentLoadKg: totalWeightKg,
              assignedDeliveryId: deliveryId,
            }
          : v
      )
    );

    setDeliveries((prev) => [newDelivery, ...prev]);

    pushTimelineEvent({
      category: 'dispatch',
      severity: 'info',
      title: `Dispatch ${deliveryId} Scheduled (DEMO)`,
      detail: `${input.quantity} ${supplyItem.unitLabel} of ${supplyItem.name} assigned to ${vehicle.callSign} via ${route.name}.`,
    });

    return {
      ok: true,
      message: `Dispatch ${deliveryId} created and validated against capacity and route safety.`,
    };
  }

  async function advanceDeliveryStatus(deliveryId: string): Promise<ActionResult> {
    const delivery = deliveries.find((d) => d.id === deliveryId);
    if (!delivery) {
      return { ok: false, message: `Delivery ${deliveryId} not found.` };
    }
    const nextStatus = NEXT_DELIVERY_STATUS[delivery.status];
    if (!nextStatus) {
      return { ok: false, message: `Delivery ${deliveryId} is already delivered.` };
    }

    if (connectionMode === 'backend_live') {
      setIsSyncing(true);
      try {
        await updateDeliveryStatusApi(deliveryId, nextStatus);
        await loadFromBackend();
        return {
          ok: true,
          message: `Delivery ${deliveryId} progressed to ${nextStatus.replace('_', ' ')} in SQLite.`,
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof ApiError
              ? err.message
              : 'Failed to update delivery status.',
        };
      } finally {
        setIsSyncing(false);
      }
    }

    const now = new Date().toISOString();
    setDeliveries((prev) =>
      prev.map((d) =>
        d.id === deliveryId ? { ...d, status: nextStatus, updatedAt: now } : d
      )
    );

    if (nextStatus === 'in_transit' || nextStatus === 'dispatched') {
      setVehicles((prev) =>
        prev.map((v) =>
          v.id === delivery.vehicleId ? { ...v, status: 'en_route' } : v
        )
      );
    } else if (nextStatus === 'delivered') {
      setVehicles((prev) =>
        prev.map((v) =>
          v.id === delivery.vehicleId
            ? {
                ...v,
                status: 'available',
                currentLoadKg: 0,
                assignedDeliveryId: undefined,
              }
            : v
        )
      );
      setSupplyItems((prev) =>
        prev.map((item) =>
          item.id === delivery.supplyItemId
            ? {
                ...item,
                reservedUnits: Math.max(0, item.reservedUnits - delivery.quantity),
              }
            : item
        )
      );
    }

    pushTimelineEvent({
      category: nextStatus === 'delivered' ? 'delivery' : 'dispatch',
      severity: nextStatus === 'delivered' ? 'success' : 'info',
      title: `Delivery ${deliveryId} -> ${nextStatus.replace('_', ' ').toUpperCase()} (DEMO)`,
      detail: `${delivery.quantity} units (${delivery.supplyName}) updated to ${nextStatus.replace('_', ' ')}.`,
    });

    return {
      ok: true,
      message: `Delivery ${deliveryId} progressed to ${nextStatus.replace('_', ' ')}.`,
    };
  }

  async function updateCorridorStatus(
    corridorId: string,
    status: RoadStatus
  ): Promise<ActionResult> {
    if (connectionMode === 'backend_live') {
      setIsSyncing(true);
      try {
        await updateRouteStatusApi(corridorId, status);
        await loadFromBackend();
        return {
          ok: true,
          message: `Corridor ${corridorId} updated to ${status} in SQLite.`,
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof ApiError
              ? err.message
              : 'Failed to update corridor status.',
        };
      } finally {
        setIsSyncing(false);
      }
    }

    const corridor = corridors.find((c) => c.id === corridorId);
    if (!corridor) {
      return { ok: false, message: `Corridor ${corridorId} not found.` };
    }

    setCorridors((prev) =>
      prev.map((c) => (c.id === corridorId ? { ...c, status } : c))
    );

    pushTimelineEvent({
      category: 'hazard',
      severity:
        status === 'blocked'
          ? 'critical'
          : status === 'restricted'
            ? 'high'
            : 'success',
      title: `Corridor ${corridor.id} Marked ${status.toUpperCase()} (DEMO)`,
      detail: `${corridor.name} access updated by operator.`,
    });

    return { ok: true, message: `Corridor ${corridor.name} updated to ${status}.` };
  }

  async function toggleVehicleMaintenance(vehicleId: string): Promise<ActionResult> {
    const vehicle = vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) {
      return { ok: false, message: `Vehicle ${vehicleId} not found.` };
    }
    if (vehicle.status === 'assigned' || vehicle.status === 'en_route') {
      return {
        ok: false,
        message: `Cannot change maintenance status while ${vehicle.callSign} is assigned to an active delivery.`,
      };
    }

    const nextStatus = vehicle.status === 'maintenance' ? 'available' : 'maintenance';

    if (connectionMode === 'backend_live') {
      setIsSyncing(true);
      try {
        await updateVehicleStatusApi(vehicleId, nextStatus);
        await loadFromBackend();
        return {
          ok: true,
          message: `Vehicle ${vehicle.callSign} updated to ${nextStatus} in SQLite.`,
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof ApiError
              ? err.message
              : 'Failed to update vehicle status.',
        };
      } finally {
        setIsSyncing(false);
      }
    }

    setVehicles((prev) =>
      prev.map((v) => (v.id === vehicleId ? { ...v, status: nextStatus } : v))
    );

    pushTimelineEvent({
      category: 'system',
      severity: nextStatus === 'maintenance' ? 'moderate' : 'success',
      title: `Vehicle ${vehicle.callSign} -> ${nextStatus.toUpperCase()} (DEMO)`,
      detail: `Fleet readiness status toggled by operator.`,
    });

    return {
      ok: true,
      message: `Vehicle ${vehicle.callSign} set to ${nextStatus}.`,
    };
  }

  async function resetDemoScenario(): Promise<ActionResult> {
    if (connectionMode === 'backend_live') {
      setIsSyncing(true);
      try {
        await resetDemoApi();
        await loadFromBackend();
        return {
          ok: true,
          message: 'SQLite DEMO database restored to baseline scenario.',
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof ApiError
              ? err.message
              : 'Failed to reset backend DEMO scenario.',
        };
      } finally {
        setIsSyncing(false);
      }
    }

    setLocations([...DEMO_AFFECTED_LOCATIONS]);
    setSuppliers([...DEMO_SUPPLIERS]);
    setIncidents([...DEMO_INCIDENTS]);
    setSupplyItems([...DEMO_SUPPLY_ITEMS]);
    setVehicles([...DEMO_VEHICLES]);
    setCorridors([...DEMO_CORRIDORS]);
    setDeliveries([...DEMO_DELIVERIES]);
    setTimelineEvents([
      {
        id: createEventId(),
        timestamp: new Date().toISOString(),
        category: 'system',
        severity: 'info',
        title: 'DEMO Scenario Reset to Baseline (DEMO)',
        detail: 'All 3 locations, 5 suppliers, 6 vehicles, and deliveries restored.',
        isDemo: true,
      },
      ...DEMO_TIMELINE_EVENTS,
    ]);

    return { ok: true, message: 'Offline DEMO scenario reset to baseline.' };
  }

  return (
    <EmergencyContext.Provider
      value={{
        locations,
        incidents,
        suppliers,
        supplyItems,
        vehicles,
        corridors,
        deliveries,
        timelineEvents,
        agents,
        kpis,
        isLoading,
        isSyncing,
        connectionMode,
        backendError,
        retryConnection: loadFromBackend,
        addIncident,
        updateIncidentStatus,
        createDispatch,
        advanceDeliveryStatus,
        updateCorridorStatus,
        toggleVehicleMaintenance,
        resetDemoScenario,
      }}
    >
      {children}
    </EmergencyContext.Provider>
  );
}

export function useEmergency(): EmergencyContextValue {
  const ctx = useContext(EmergencyContext);
  if (!ctx) {
    throw new Error('useEmergency must be used inside EmergencyProvider');
  }
  return ctx;
}
