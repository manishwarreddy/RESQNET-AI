export type PageId =
  | 'overview'
  | 'incidents'
  | 'agents'
  | 'supplies'
  | 'routes'
  | 'fleet'
  | 'deliveries'
  | 'analytics';

export type SeverityLevel = 'critical' | 'high' | 'moderate' | 'low';

export type IncidentStatus = 'active' | 'responding' | 'contained';

export type SupplyCategory =
  | 'Medical'
  | 'Water'
  | 'Food'
  | 'Shelter'
  | 'Power & Comms';

export type VehicleStatus = 'available' | 'assigned' | 'en_route' | 'maintenance';

export type RoadStatus = 'passable' | 'restricted' | 'blocked';

export type DeliveryStatus = 'pending' | 'dispatched' | 'in_transit' | 'delivered';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface AffectedLocation {
  id: string;
  name: string;
  zoneCode: string;
  coordinates: Coordinates;
  floodDepthMeters: number;
  affectedPopulation: number;
  vulnerabilityScore: number; // 1-10 deterministic index
  hazardSummary: string;
  isDemo: true;
}

export interface Incident {
  id: string;
  title: string;
  locationId: string;
  severity: SeverityLevel;
  status: IncidentStatus;
  reportedAt: string;
  affectedPeople: number;
  requiredCategory: SupplyCategory;
  requiredUnits: number;
  allocatedUnits: number;
  description: string;
  isDemo: true;
}

export interface SupplyItem {
  id: string;
  name: string;
  category: SupplyCategory;
  supplierId: string;
  availableUnits: number;
  reservedUnits: number;
  unitLabel: string;
  unitWeightKg: number;
  unitVolumeM3: number;
  isDemo: true;
}

export interface Supplier {
  id: string;
  name: string;
  district: string;
  coordinates: Coordinates;
  operationalStatus: 'operational' | 'limited';
  leadTimeMinutes: number;
  contactChannel: string;
  isDemo: true;
}

export interface Vehicle {
  id: string;
  callSign: string;
  type: string;
  status: VehicleStatus;
  maxWeightKg: number;
  maxVolumeM3: number;
  floodClearanceMeters: number;
  currentLoadKg: number;
  baseSupplierId: string;
  assignedDeliveryId?: string;
  coordinates: Coordinates;
  isDemo: true;
}

export interface RoadCorridor {
  id: string;
  name: string;
  fromId: string; // Supplier or waypoint ID
  toId: string; // Location or waypoint ID
  distanceKm: number;
  estimatedMinutes: number;
  status: RoadStatus;
  minClearanceMeters: number;
  hazardNote: string;
  path: Coordinates[];
  isDemo: true;
}

export interface Delivery {
  id: string;
  incidentId: string;
  locationId: string;
  supplierId: string;
  supplyItemId: string;
  supplyName: string;
  category: SupplyCategory;
  quantity: number;
  totalWeightKg: number;
  totalVolumeM3: number;
  vehicleId: string;
  routeId: string;
  status: DeliveryStatus;
  priorityScore: number;
  createdAt: string;
  updatedAt: string;
  isDemo: true;
}

export interface AgentModule {
  id: string;
  name: string;
  role: string;
  status: 'standby_demo' | 'deterministic_local';
  geminiIntegrationPhase: 'Phase 2 Backend';
  deterministicFallback: string;
  responsibilities: string[];
  lastRunMode: 'DEMO Placeholder (No Live AI)';
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  category: 'incident' | 'allocation' | 'dispatch' | 'delivery' | 'hazard' | 'system';
  severity: SeverityLevel | 'info' | 'success';
  title: string;
  detail: string;
  isDemo: true;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export type AiExecutionSource = 'gemini_ai' | 'deterministic_fallback';

export interface AiResourceRequirement {
  category: SupplyCategory;
  item_hint: string;
  requested_quantity: number;
  unit_label: string;
  rationale: string;
}

export interface GeminiEmergencyAnalysis {
  emergency_summary: string;
  risk_assessment: string;
  recommended_priority: SeverityLevel;
  essential_resources: AiResourceRequirement[];
  reasoning_summary: string;
  uncertainties: string[];
  recommended_next_actions: string[];
  confidence_note: string;
}

export interface AiAnalysisResponse {
  record_id: number;
  incident_id: string;
  source: AiExecutionSource;
  status: 'success' | 'fallback';
  model_name: string;
  fallback_reason: string | null;
  latency_ms: number;
  prompt_tokens: number;
  response_tokens: number;
  total_tokens: number;
  deterministic_priority_score: number;
  requires_human_approval: boolean;
  is_demo_data: boolean;
  analysis: GeminiEmergencyAnalysis;
  created_at: string;
}

export interface ValidatedAllocationRecommendation {
  supply_item_id: string;
  supplier_id: string;
  supply_name: string;
  category: string;
  ai_suggested_quantity: number;
  validated_quantity: number;
  available_stock: number;
  recommended_vehicle_id: string | null;
  recommended_vehicle_call_sign: string | null;
  recommended_route_id: string | null;
  recommended_route_name: string | null;
  validation_status:
    | 'approved_for_human_review'
    | 'adjusted_to_constraints'
    | 'rejected_unsafe';
  validation_notes: string[];
  rationale: string;
}

export interface AiPrioritizationResponse {
  record_id: number;
  incident_id: string;
  source: AiExecutionSource;
  status: 'success' | 'fallback';
  model_name: string;
  fallback_reason: string | null;
  latency_ms: number;
  prompt_tokens: number;
  response_tokens: number;
  total_tokens: number;
  requires_human_approval: boolean;
  is_demo_data: boolean;
  location_priority_order: string[];
  allocation_rationale: string;
  potential_shortages: string[];
  uncertainties: string[];
  validated_recommendations: ValidatedAllocationRecommendation[];
  created_at: string;
}

export interface AiStatusOut {
  service: string;
  configured: boolean;
  model: string;
  timeout_seconds: number;
  max_retries: number;
  fallback_mode_active: boolean;
  sdk: string;
}

export interface AiHistoryItemOut {
  id: number;
  incident_id: string;
  operation_type: string;
  source: string;
  model_name: string;
  status: string;
  fallback_reason: string | null;
  latency_ms: number;
  total_tokens: number;
  decision_summary: string;
  requires_human_approval: boolean;
  created_at: string;
}

export interface AiUsageStatsOut {
  total_requests: number;
  gemini_success_count: number;
  fallback_count: number;
  total_prompt_tokens: number;
  total_response_tokens: number;
  total_tokens: number;
  average_latency_ms: number;
}

export type SwarmExecutionStatus =
  | 'PENDING'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FALLBACK'
  | 'FAILED'
  | 'NEEDS_HUMAN_REVIEW';

export type SwarmAgentSource =
  | 'gemini_ai'
  | 'deterministic_logic'
  | 'deterministic_fallback'
  | 'simulated_data';

export interface SwarmAgentDefinitionOut {
  step_order: number;
  agent_id: string;
  agent_name: string;
  role: string;
  depends_on: string[];
  responsibilities: string[];
  uses_gemini: boolean;
  latest_status: SwarmExecutionStatus | null;
  latest_run_id: string | null;
}

export interface SwarmAgentExecutionOut {
  step_order: number;
  agent_id: string;
  agent_name: string;
  depends_on: string[];
  status: SwarmExecutionStatus;
  source: SwarmAgentSource;
  duration_ms: number;
  summary: string;
  output: Record<string, unknown>;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface ProposedDispatchPlanItem {
  supply_item_id: string;
  supply_name: string;
  supplier_id: string;
  category: string;
  requested_quantity: number;
  validated_quantity: number;
  available_stock: number;
  vehicle_id: string | null;
  vehicle_call_sign: string | null;
  route_id: string | null;
  route_name: string | null;
  feasible: boolean;
  status: string;
  traceable_reason: string;
}

export interface ConsolidatedResponsePlanOut {
  incident_id: string;
  incident_title: string;
  location_id: string;
  location_name: string;
  overall_status: SwarmExecutionStatus;
  feasible: boolean;
  requires_human_approval: boolean;
  is_demo_data: boolean;
  used_gemini_ai: boolean;
  location_priority_ranking: Array<{
    location_id: string;
    location_name: string;
    priority_score: number;
    reason: string;
  }>;
  proposed_dispatches: ProposedDispatchPlanItem[];
  shortages: string[];
  conflicts_and_blockers: string[];
  weather_and_hazard_notes: string[];
  uncertainties: string[];
  recommended_actions: string[];
}

export interface SwarmRunOut {
  id: string;
  incident_id: string;
  status: SwarmExecutionStatus;
  current_step: number;
  operator_note: string | null;
  used_gemini_ai: boolean;
  requires_human_approval: boolean;
  error_message: string | null;
  duration_ms: number;
  started_at: string;
  completed_at: string | null;
  is_demo: boolean;
}

export interface SwarmRunDetailOut extends SwarmRunOut {
  agents: SwarmAgentExecutionOut[];
  shared_state: Record<string, unknown>;
  final_plan: ConsolidatedResponsePlanOut | null;
}
