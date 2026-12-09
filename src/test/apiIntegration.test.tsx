import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';

function buildSnapshotPayloadMap(): Record<string, unknown> {
  return {
    '/api/locations': [
      {
        id: 'LOC-01',
        name: 'Riverside Ward 4 (DEMO)',
        zone_code: 'ZONE-R4',
        lat: 29.768,
        lng: -95.352,
        flood_depth_meters: 2.1,
        affected_population: 4200,
        vulnerability_score: 9,
        hazard_summary: 'Simulated levee breach (DEMO).',
        is_demo: true,
      },
    ],
    '/api/incidents': [
      {
        id: 'INC-201',
        title: 'SQLite Persisted Incident (DEMO)',
        location_id: 'LOC-01',
        severity: 'critical',
        status: 'active',
        reported_at: '2026-12-09T09:15:00Z',
        affected_people: 4200,
        required_category: 'Medical',
        required_units: 80,
        allocated_units: 20,
        description: 'Loaded from SQLite via FastAPI.',
        is_demo: true,
      },
    ],
    '/api/suppliers': [
      {
        id: 'SUP-01',
        name: 'Metro Medical Depot Alpha (DEMO)',
        district: 'Central Medical District',
        lat: 29.754,
        lng: -95.388,
        operational_status: 'operational',
        lead_time_minutes: 15,
        contact_channel: 'MED-OPS-01 (DEMO)',
        is_demo: true,
      },
    ],
    '/api/inventory': [
      {
        id: 'ITM-01',
        name: 'Trauma & Flood Medical Kits (DEMO)',
        category: 'Medical',
        supplier_id: 'SUP-01',
        available_units: 240,
        reserved_units: 60,
        unit_label: 'kits',
        unit_weight_kg: 8.5,
        unit_volume_m3: 0.04,
        is_demo: true,
      },
    ],
    '/api/vehicles': [
      {
        id: 'VEH-03',
        call_sign: 'RESQ-4X4-204 (DEMO)',
        vehicle_type: 'High-Clearance 4x4 Utility Van',
        status: 'available',
        max_weight_kg: 1800,
        max_volume_m3: 8,
        flood_clearance_meters: 0.85,
        current_load_kg: 0,
        base_supplier_id: 'SUP-01',
        assigned_delivery_id: null,
        lat: 29.754,
        lng: -95.388,
        is_demo: true,
      },
    ],
    '/api/routes': [
      {
        id: 'RTE-02',
        name: 'Elevated North Loop Bypass (DEMO)',
        from_id: 'SUP-01',
        to_id: 'LOC-01',
        distance_km: 8.6,
        estimated_minutes: 22,
        status: 'passable',
        min_clearance_meters: 0.3,
        hazard_note: 'Elevated viaduct open.',
        path_json: '[]',
        is_demo: true,
      },
    ],
    '/api/deliveries': [],
    '/api/agents/logs': [
      {
        id: 1,
        category: 'incident',
        severity: 'critical',
        title: 'Persisted Agent Log (DEMO)',
        detail: 'Loaded from SQLite agent_activity_logs.',
        created_at: '2026-12-09T09:15:00Z',
        is_demo: true,
      },
    ],
    '/api/ai/status': {
      service: 'Google Gemini API',
      configured: true,
      model: 'gemini-2.5-flash',
      timeout_seconds: 15,
      max_retries: 2,
      fallback_mode_active: false,
      sdk: 'google-genai',
    },
    '/api/ai/usage': {
      total_requests: 2,
      gemini_success_count: 2,
      fallback_count: 0,
      total_prompt_tokens: 280,
      total_response_tokens: 180,
      total_tokens: 460,
      average_latency_ms: 412.5,
    },
    '/api/ai/history': [
      {
        id: 1,
        incident_id: 'INC-201',
        operation_type: 'analyze',
        source: 'gemini_ai',
        model_name: 'gemini-2.5-flash',
        status: 'success',
        fallback_reason: null,
        latency_ms: 410,
        total_tokens: 230,
        decision_summary: 'Riverside clinic critical trauma kit analysis.',
        requires_human_approval: true,
        created_at: '2026-12-09T10:00:00Z',
      },
    ],
    '/api/swarm/agents': [
      {
        step_order: 1,
        agent_id: 'AGT-1-EMERGENCY',
        agent_name: 'Emergency Intelligence Agent',
        role: 'Incident Severity, Impact & Uncertainty Assessment',
        depends_on: [],
        responsibilities: ['Analyze incident severity and uncertainties'],
        uses_gemini: true,
        latest_status: null,
        latest_run_id: null,
      },
      {
        step_order: 2,
        agent_id: 'AGT-2-HAZARD',
        agent_name: 'Weather & Hazard Intelligence Agent',
        role: 'Simulated Flood Depth & Corridor Hazard Assessment',
        depends_on: ['AGT-1-EMERGENCY'],
        responsibilities: ['Label simulated weather explicitly'],
        uses_gemini: false,
        latest_status: null,
        latest_run_id: null,
      },
      {
        step_order: 3,
        agent_id: 'AGT-3-SUPPLY',
        agent_name: 'Supply Intelligence Agent',
        role: 'Supplier Proximity, Stock Availability & Shortfall Analysis',
        depends_on: ['AGT-1-EMERGENCY', 'AGT-2-HAZARD'],
        responsibilities: ['Check real SQLite inventory'],
        uses_gemini: false,
        latest_status: null,
        latest_run_id: null,
      },
      {
        step_order: 4,
        agent_id: 'AGT-4-PRIORITY',
        agent_name: 'Priority & Allocation Agent',
        role: 'Multi-Location Prioritization & Constrained Supply Allocation',
        depends_on: ['AGT-1-EMERGENCY', 'AGT-2-HAZARD', 'AGT-3-SUPPLY'],
        responsibilities: ['Rank affected zones and bound quantities'],
        uses_gemini: true,
        latest_status: null,
        latest_run_id: null,
      },
      {
        step_order: 5,
        agent_id: 'AGT-5-ROUTE',
        agent_name: 'Route Intelligence Agent',
        role: 'Blocked-Road Rejection & Vehicle Capacity Matching',
        depends_on: ['AGT-2-HAZARD', 'AGT-3-SUPPLY', 'AGT-4-PRIORITY'],
        responsibilities: ['Reject blocked corridors'],
        uses_gemini: false,
        latest_status: null,
        latest_run_id: null,
      },
      {
        step_order: 6,
        agent_id: 'AGT-6-LOGISTICS',
        agent_name: 'Logistics & Verification Agent',
        role: 'End-to-End Feasibility Verification & Consolidated Response Plan',
        depends_on: [
          'AGT-1-EMERGENCY',
          'AGT-2-HAZARD',
          'AGT-3-SUPPLY',
          'AGT-4-PRIORITY',
          'AGT-5-ROUTE',
        ],
        responsibilities: ['Require human approval before dispatch'],
        uses_gemini: false,
        latest_status: null,
        latest_run_id: null,
      },
    ],
    '/api/swarm/runs': [],
  };
}

describe('Frontend <-> FastAPI Backend Integration', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows offline fallback banner with Retry button when backend is unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network offline'));

    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByText(/Offline Fallback \(Not Persisted\)/i)
      ).toBeInTheDocument();
    });

    expect(
      screen.getByRole('button', { name: /Retry Backend Connection/i })
    ).toBeInTheDocument();
  });

  it('runs six-agent swarm orchestration, polls status transitions, and displays consolidated plan with human approval gate', async () => {
    const payloadByPath = buildSnapshotPayloadMap();
    let pollCount = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.endsWith('/api/swarm/run/INC-201')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: 'SWARM-1001',
              incident_id: 'INC-201',
              status: 'PENDING',
              current_step: 0,
              operator_note: null,
              used_gemini_ai: false,
              requires_human_approval: true,
              error_message: null,
              duration_ms: 0,
              started_at: '2026-12-09T12:00:00Z',
              completed_at: null,
              is_demo: true,
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }

      if (url.endsWith('/api/swarm/runs/SWARM-1001')) {
        pollCount += 1;
        const isDone = pollCount >= 2;
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: 'SWARM-1001',
              incident_id: 'INC-201',
              status: isDone ? 'FALLBACK' : 'RUNNING',
              current_step: isDone ? 6 : 2,
              operator_note: null,
              used_gemini_ai: false,
              requires_human_approval: true,
              error_message: null,
              duration_ms: isDone ? 85 : 15,
              started_at: '2026-12-09T12:00:00Z',
              completed_at: isDone ? '2026-12-09T12:00:01Z' : null,
              is_demo: true,
              agents: [
                {
                  step_order: 1,
                  agent_id: 'AGT-1-EMERGENCY',
                  agent_name: 'Emergency Intelligence Agent',
                  depends_on: [],
                  status: 'FALLBACK',
                  source: 'deterministic_fallback',
                  duration_ms: 12,
                  summary: 'Deterministic emergency assessment completed.',
                  output: {},
                  error_message: null,
                  started_at: '2026-12-09T12:00:00Z',
                  completed_at: '2026-12-09T12:00:00Z',
                },
                {
                  step_order: 2,
                  agent_id: 'AGT-2-HAZARD',
                  agent_name: 'Weather & Hazard Intelligence Agent',
                  depends_on: ['AGT-1-EMERGENCY'],
                  status: isDone ? 'COMPLETED' : 'RUNNING',
                  source: 'simulated_data',
                  duration_ms: 10,
                  summary: 'Evaluated 3 DEMO zones; live weather: unknown.',
                  output: {},
                  error_message: null,
                  started_at: '2026-12-09T12:00:00Z',
                  completed_at: isDone ? '2026-12-09T12:00:00Z' : null,
                },
              ],
              shared_state: {},
              final_plan: isDone
                ? {
                    incident_id: 'INC-201',
                    incident_title: 'Riverside Clinic (DEMO)',
                    location_id: 'LOC-01',
                    location_name: 'Riverside Ward 4 (DEMO)',
                    overall_status: 'COMPLETED',
                    feasible: true,
                    requires_human_approval: true,
                    is_demo_data: true,
                    used_gemini_ai: false,
                    location_priority_ranking: [
                      {
                        location_id: 'LOC-01',
                        location_name: 'Riverside Ward 4 (DEMO)',
                        priority_score: 94,
                        reason: 'Flood depth 2.1m, 4200 residents affected.',
                      },
                    ],
                    proposed_dispatches: [
                      {
                        supply_item_id: 'ITM-01',
                        supply_name: 'Trauma & Flood Medical Kits (DEMO)',
                        supplier_id: 'SUP-01',
                        category: 'Medical',
                        requested_quantity: 60,
                        validated_quantity: 60,
                        available_stock: 240,
                        vehicle_id: 'VEH-03',
                        vehicle_call_sign: 'RESQ-4X4-204 (DEMO)',
                        route_id: 'RTE-02',
                        route_name: 'Elevated North Loop Bypass (DEMO)',
                        feasible: true,
                        status: 'READY_FOR_HUMAN_APPROVAL',
                        traceable_reason: 'Passed stock, capacity, and safe corridor checks.',
                      },
                    ],
                    shortages: [],
                    conflicts_and_blockers: [],
                    weather_and_hazard_notes: ['High floodwater depth at Riverside Ward 4.'],
                    uncertainties: ['No live weather API connected.'],
                    recommended_actions: ['Approve dispatch on Delivery Tracking.'],
                  }
                : null,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }

      const match = Object.entries(payloadByPath).find(([path]) => url.endsWith(path));
      return Promise.resolve(
        new Response(JSON.stringify(match ? match[1] : []), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    });

    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/SQLite Backend Connected/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /AI Agent Swarm/i }));

    await waitFor(() => {
      expect(screen.getByText(/Six-Agent Dependency Pipeline/i)).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole('button', { name: /Run Emergency Response Swarm/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Consolidated Emergency Response Plan — INC-201/i)
      ).toBeInTheDocument();
    });

    expect(screen.getByText(/Human Approval Required:/i)).toBeInTheDocument();
    expect(screen.getByText(/RESQ-4X4-204 \(DEMO\)/i)).toBeInTheDocument();
    expect(screen.getAllByText(/DETERMINISTIC FALLBACK/i).length).toBeGreaterThan(0);
  });

  it('displays error banner when swarm orchestration fails to start', async () => {
    const payloadByPath = buildSnapshotPayloadMap();

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/swarm/run/INC-201')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ detail: 'Swarm run already RUNNING for incident INC-201.' }),
            { status: 409, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      const match = Object.entries(payloadByPath).find(([path]) => url.endsWith(path));
      return Promise.resolve(
        new Response(JSON.stringify(match ? match[1] : []), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    });

    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/SQLite Backend Connected/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /AI Agent Swarm/i }));
    await user.click(
      screen.getByRole('button', { name: /Run Emergency Response Swarm/i })
    );

    await waitFor(() => {
      expect(
        screen.getByRole('alert', { name: /Swarm or Gemini API Error/i })
      ).toHaveTextContent(/Swarm run already RUNNING/i);
    });
  });
});
