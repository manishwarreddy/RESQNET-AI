import type {
  AffectedLocation,
  AiAnalysisResponse,
  AiHistoryItemOut,
  AiPrioritizationResponse,
  AiStatusOut,
  AiUsageStatsOut,
  Coordinates,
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
  SwarmAgentDefinitionOut,
  SwarmRunDetailOut,
  SwarmRunOut,
  TimelineEvent,
  Vehicle,
  VehicleStatus,
} from '@/types/emergency';

const DEFAULT_API_BASE_URL = 'http://localhost:8000';
const REQUEST_TIMEOUT_MS = 5000;
const AI_REQUEST_TIMEOUT_MS = 25000;

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  return DEFAULT_API_BASE_URL;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface HealthResponseDto {
  status: string;
  database: string;
  demo_mode: boolean;
  gemini_integrated: boolean;
}

interface LocationDto {
  id: string;
  name: string;
  zone_code: string;
  lat: number;
  lng: number;
  flood_depth_meters: number;
  affected_population: number;
  vulnerability_score: number;
  hazard_summary: string;
  is_demo: boolean;
}

interface IncidentDto {
  id: string;
  title: string;
  location_id: string;
  severity: SeverityLevel;
  status: IncidentStatus;
  reported_at: string;
  affected_people: number;
  required_category: SupplyCategory;
  required_units: number;
  allocated_units: number;
  description: string;
  is_demo: boolean;
}

interface SupplierDto {
  id: string;
  name: string;
  district: string;
  lat: number;
  lng: number;
  operational_status: 'operational' | 'limited';
  lead_time_minutes: number;
  contact_channel: string;
  is_demo: boolean;
}

interface InventoryDto {
  id: string;
  name: string;
  category: SupplyCategory;
  supplier_id: string;
  available_units: number;
  reserved_units: number;
  unit_label: string;
  unit_weight_kg: number;
  unit_volume_m3: number;
  is_demo: boolean;
}

interface VehicleDto {
  id: string;
  call_sign: string;
  vehicle_type: string;
  status: VehicleStatus;
  max_weight_kg: number;
  max_volume_m3: number;
  flood_clearance_meters: number;
  current_load_kg: number;
  base_supplier_id: string;
  assigned_delivery_id: string | null;
  lat: number;
  lng: number;
  is_demo: boolean;
}

interface CorridorDto {
  id: string;
  name: string;
  from_id: string;
  to_id: string;
  distance_km: number;
  estimated_minutes: number;
  status: RoadStatus;
  min_clearance_meters: number;
  hazard_note: string;
  path_json: string;
  is_demo: boolean;
}

interface DeliveryDto {
  id: string;
  incident_id: string;
  location_id: string;
  supplier_id: string;
  supply_item_id: string;
  supply_name: string;
  category: SupplyCategory;
  quantity: number;
  total_weight_kg: number;
  total_volume_m3: number;
  vehicle_id: string;
  route_id: string;
  status: DeliveryStatus;
  priority_score: number;
  created_at: string;
  updated_at: string;
  is_demo: boolean;
}

interface AgentLogDto {
  id: number;
  category: TimelineEvent['category'];
  severity: TimelineEvent['severity'];
  title: string;
  detail: string;
  created_at: string;
  is_demo: boolean;
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<T> {
  const controller =
    typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)
      ? null
      : new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const fetchPromise = fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...(controller ? { signal: controller.signal } : {}),
    });

    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeoutId = setTimeout(() => {
        controller?.abort();
        reject(new ApiError('Backend request timed out.', 0));
      }, timeoutMs);
    });

    const response = await Promise.race([fetchPromise, timeoutPromise]);

    if (!response.ok) {
      let detail = `Request failed (${response.status})`;
      try {
        const body = (await response.json()) as { detail?: unknown };
        if (typeof body.detail === 'string') {
          detail = body.detail;
        } else if (Array.isArray(body.detail)) {
          detail = body.detail
            .map((entry) =>
              typeof entry === 'object' && entry && 'msg' in entry
                ? String((entry as { msg: unknown }).msg)
                : JSON.stringify(entry)
            )
            .join('; ');
        }
      } catch {
        // Use generic status message if error body is non-JSON
      }
      throw new ApiError(detail, response.status);
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('Backend request timed out.', 0);
    }
    throw new ApiError(
      err instanceof Error ? err.message : 'Unable to reach backend API.',
      0
    );
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

function mapLocation(dto: LocationDto): AffectedLocation {
  return {
    id: dto.id,
    name: dto.name,
    zoneCode: dto.zone_code,
    coordinates: { lat: dto.lat, lng: dto.lng },
    floodDepthMeters: dto.flood_depth_meters,
    affectedPopulation: dto.affected_population,
    vulnerabilityScore: dto.vulnerability_score,
    hazardSummary: dto.hazard_summary,
    isDemo: true,
  };
}

function mapIncident(dto: IncidentDto): Incident {
  return {
    id: dto.id,
    title: dto.title,
    locationId: dto.location_id,
    severity: dto.severity,
    status: dto.status,
    reportedAt: dto.reported_at,
    affectedPeople: dto.affected_people,
    requiredCategory: dto.required_category,
    requiredUnits: dto.required_units,
    allocatedUnits: dto.allocated_units,
    description: dto.description,
    isDemo: true,
  };
}

function mapSupplier(dto: SupplierDto): Supplier {
  return {
    id: dto.id,
    name: dto.name,
    district: dto.district,
    coordinates: { lat: dto.lat, lng: dto.lng },
    operationalStatus: dto.operational_status,
    leadTimeMinutes: dto.lead_time_minutes,
    contactChannel: dto.contact_channel,
    isDemo: true,
  };
}

function mapInventoryItem(dto: InventoryDto): SupplyItem {
  return {
    id: dto.id,
    name: dto.name,
    category: dto.category,
    supplierId: dto.supplier_id,
    availableUnits: dto.available_units,
    reservedUnits: dto.reserved_units,
    unitLabel: dto.unit_label,
    unitWeightKg: dto.unit_weight_kg,
    unitVolumeM3: dto.unit_volume_m3,
    isDemo: true,
  };
}

function mapVehicle(dto: VehicleDto): Vehicle {
  return {
    id: dto.id,
    callSign: dto.call_sign,
    type: dto.vehicle_type,
    status: dto.status,
    maxWeightKg: dto.max_weight_kg,
    maxVolumeM3: dto.max_volume_m3,
    floodClearanceMeters: dto.flood_clearance_meters,
    currentLoadKg: dto.current_load_kg,
    baseSupplierId: dto.base_supplier_id,
    assignedDeliveryId: dto.assigned_delivery_id ?? undefined,
    coordinates: { lat: dto.lat, lng: dto.lng },
    isDemo: true,
  };
}

function mapCorridor(dto: CorridorDto): RoadCorridor {
  let path: Coordinates[] = [];
  try {
    const parsed = JSON.parse(dto.path_json) as Coordinates[];
    if (Array.isArray(parsed)) {
      path = parsed;
    }
  } catch {
    path = [];
  }

  return {
    id: dto.id,
    name: dto.name,
    fromId: dto.from_id,
    toId: dto.to_id,
    distanceKm: dto.distance_km,
    estimatedMinutes: dto.estimated_minutes,
    status: dto.status,
    minClearanceMeters: dto.min_clearance_meters,
    hazardNote: dto.hazard_note,
    path,
    isDemo: true,
  };
}

function mapDelivery(dto: DeliveryDto): Delivery {
  return {
    id: dto.id,
    incidentId: dto.incident_id,
    locationId: dto.location_id,
    supplierId: dto.supplier_id,
    supplyItemId: dto.supply_item_id,
    supplyName: dto.supply_name,
    category: dto.category,
    quantity: dto.quantity,
    totalWeightKg: dto.total_weight_kg,
    totalVolumeM3: dto.total_volume_m3,
    vehicleId: dto.vehicle_id,
    routeId: dto.route_id,
    status: dto.status,
    priorityScore: dto.priority_score,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    isDemo: true,
  };
}

function mapLogToTimeline(dto: AgentLogDto): TimelineEvent {
  return {
    id: `EVT-${dto.id}`,
    timestamp: dto.created_at,
    category: dto.category,
    severity: dto.severity,
    title: dto.title,
    detail: dto.detail,
    isDemo: true,
  };
}

export interface CommandCenterSnapshot {
  locations: AffectedLocation[];
  incidents: Incident[];
  suppliers: Supplier[];
  supplyItems: SupplyItem[];
  vehicles: Vehicle[];
  corridors: RoadCorridor[];
  deliveries: Delivery[];
  timelineEvents: TimelineEvent[];
}

export async function checkBackendHealth(): Promise<HealthResponseDto> {
  return requestJson<HealthResponseDto>('/api/health');
}

export async function fetchCommandCenterSnapshot(): Promise<CommandCenterSnapshot> {
  const [
    locations,
    incidents,
    suppliers,
    inventory,
    vehicles,
    corridors,
    deliveries,
    logs,
  ] = await Promise.all([
    requestJson<LocationDto[]>('/api/locations'),
    requestJson<IncidentDto[]>('/api/incidents'),
    requestJson<SupplierDto[]>('/api/suppliers'),
    requestJson<InventoryDto[]>('/api/inventory'),
    requestJson<VehicleDto[]>('/api/vehicles'),
    requestJson<CorridorDto[]>('/api/routes'),
    requestJson<DeliveryDto[]>('/api/deliveries'),
    requestJson<AgentLogDto[]>('/api/agents/logs'),
  ]);

  return {
    locations: locations.map(mapLocation),
    incidents: incidents.map(mapIncident),
    suppliers: suppliers.map(mapSupplier),
    supplyItems: inventory.map(mapInventoryItem),
    vehicles: vehicles.map(mapVehicle),
    corridors: corridors.map(mapCorridor),
    deliveries: deliveries.map(mapDelivery),
    timelineEvents: logs.map(mapLogToTimeline),
  };
}

export async function createIncidentApi(input: {
  title: string;
  locationId: string;
  severity: SeverityLevel;
  affectedPeople: number;
  requiredCategory: SupplyCategory;
  requiredUnits: number;
  description: string;
}): Promise<Incident> {
  const dto = await requestJson<IncidentDto>('/api/incidents', {
    method: 'POST',
    body: JSON.stringify({
      title: input.title,
      location_id: input.locationId,
      severity: input.severity,
      affected_people: input.affectedPeople,
      required_category: input.requiredCategory,
      required_units: input.requiredUnits,
      description: input.description,
    }),
  });
  return mapIncident(dto);
}

export async function updateIncidentStatusApi(
  incidentId: string,
  status: IncidentStatus
): Promise<Incident> {
  const dto = await requestJson<IncidentDto>(`/api/incidents/${incidentId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  return mapIncident(dto);
}

export async function createDeliveryApi(input: {
  incidentId: string;
  supplyItemId: string;
  quantity: number;
  vehicleId: string;
  routeId: string;
}): Promise<Delivery> {
  const dto = await requestJson<DeliveryDto>('/api/deliveries', {
    method: 'POST',
    body: JSON.stringify({
      incident_id: input.incidentId,
      supply_item_id: input.supplyItemId,
      quantity: input.quantity,
      vehicle_id: input.vehicleId,
      route_id: input.routeId,
    }),
  });
  return mapDelivery(dto);
}

export async function updateDeliveryStatusApi(
  deliveryId: string,
  status: DeliveryStatus
): Promise<Delivery> {
  const dto = await requestJson<DeliveryDto>(`/api/deliveries/${deliveryId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  return mapDelivery(dto);
}

export async function updateRouteStatusApi(
  corridorId: string,
  status: RoadStatus
): Promise<RoadCorridor> {
  const dto = await requestJson<CorridorDto>(`/api/routes/${corridorId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  return mapCorridor(dto);
}

export async function updateVehicleStatusApi(
  vehicleId: string,
  status: VehicleStatus
): Promise<Vehicle> {
  const dto = await requestJson<VehicleDto>(`/api/vehicles/${vehicleId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  return mapVehicle(dto);
}

export async function resetDemoApi(): Promise<void> {
  await requestJson<{ status: string }>('/api/demo/reset', {
    method: 'POST',
  });
}

export async function fetchAiStatusApi(): Promise<AiStatusOut> {
  return requestJson<AiStatusOut>('/api/ai/status');
}

export async function fetchAiHistoryApi(): Promise<AiHistoryItemOut[]> {
  return requestJson<AiHistoryItemOut[]>('/api/ai/history');
}

export async function fetchAiUsageApi(): Promise<AiUsageStatsOut> {
  return requestJson<AiUsageStatsOut>('/api/ai/usage');
}

export async function analyzeIncidentAiApi(
  incidentId: string,
  operatorNote?: string
): Promise<AiAnalysisResponse> {
  return requestJson<AiAnalysisResponse>(
    `/api/ai/analyze/${incidentId}`,
    {
      method: 'POST',
      body: JSON.stringify(operatorNote ? { operator_note: operatorNote } : {}),
    },
    AI_REQUEST_TIMEOUT_MS
  );
}

export async function prioritizeIncidentAiApi(
  incidentId: string,
  operatorNote?: string
): Promise<AiPrioritizationResponse> {
  return requestJson<AiPrioritizationResponse>(
    `/api/ai/prioritize/${incidentId}`,
    {
      method: 'POST',
      body: JSON.stringify(operatorNote ? { operator_note: operatorNote } : {}),
    },
    AI_REQUEST_TIMEOUT_MS
  );
}

export async function fetchSwarmAgentsApi(): Promise<SwarmAgentDefinitionOut[]> {
  return requestJson<SwarmAgentDefinitionOut[]>('/api/swarm/agents');
}

export async function fetchSwarmRunsApi(): Promise<SwarmRunOut[]> {
  return requestJson<SwarmRunOut[]>('/api/swarm/runs');
}

export async function fetchSwarmRunDetailApi(
  runId: string
): Promise<SwarmRunDetailOut> {
  return requestJson<SwarmRunDetailOut>(`/api/swarm/runs/${runId}`);
}

export async function startSwarmRunApi(
  incidentId: string,
  operatorNote?: string
): Promise<SwarmRunOut> {
  return requestJson<SwarmRunOut>(
    `/api/swarm/run/${incidentId}`,
    {
      method: 'POST',
      body: JSON.stringify(operatorNote ? { operator_note: operatorNote } : {}),
    },
    AI_REQUEST_TIMEOUT_MS
  );
}
