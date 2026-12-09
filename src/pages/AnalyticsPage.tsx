import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Bot, Cpu, Layers, ShieldAlert } from 'lucide-react';
import { SceneViewport } from '@/components/three/SceneViewport';
import type { AnalyticsBarDatum } from '@/components/three/AnalyticsCanvasWebGL';
import { StatusBadge } from '@/components/StatusBadge';
import { fetchAiUsageApi, fetchSwarmRunsApi } from '@/services/api';
import { useEmergency } from '@/state/EmergencyContext';
import type {
  AiUsageStatsOut,
  SupplyCategory,
  SwarmRunOut,
} from '@/types/emergency';

const AnalyticsCanvasWebGL = lazy(
  () => import('@/components/three/AnalyticsCanvasWebGL')
);

type SpatialDatasetKey = 'supplies' | 'fleet' | 'zones';

const CATEGORY_ORDER: SupplyCategory[] = [
  'Medical',
  'Water',
  'Food',
  'Shelter',
  'Power & Comms',
];

export function AnalyticsPage() {
  const {
    supplyItems,
    locations,
    vehicles,
    corridors,
    deliveries,
    connectionMode,
  } = useEmergency();

  const [dataset, setDataset] = useState<SpatialDatasetKey>('supplies');
  const [selectedBar, setSelectedBar] = useState<AnalyticsBarDatum | null>(
    null
  );
  const [aiUsage, setAiUsage] = useState<AiUsageStatsOut | null>(null);
  const [swarmRuns, setSwarmRuns] = useState<SwarmRunOut[]>([]);
  const [metricsError, setMetricsError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (connectionMode !== 'backend_live') {
      setAiUsage(null);
      setSwarmRuns([]);
      setMetricsError(null);
      return;
    }
    Promise.all([fetchAiUsageApi(), fetchSwarmRunsApi()])
      .then(([usage, runs]) => {
        if (!active) return;
        setAiUsage(usage);
        setSwarmRuns(runs);
        setMetricsError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setMetricsError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch AI and swarm execution telemetry.'
        );
      });
    return () => {
      active = false;
    };
  }, [connectionMode, deliveries.length]);

  const supplyChartData = useMemo(() => {
    return CATEGORY_ORDER.map((category) => {
      const items = supplyItems.filter((i) => i.category === category);
      return {
        category,
        available: items.reduce((sum, i) => sum + i.availableUnits, 0),
        reserved: items.reduce((sum, i) => sum + i.reservedUnits, 0),
      };
    });
  }, [supplyItems]);

  const locationChartData = useMemo(
    () =>
      locations.map((loc) => ({
        id: loc.id,
        zone: loc.zoneCode,
        name: loc.name,
        affectedPopulation: loc.affectedPopulation,
        vulnerabilityScaled: loc.vulnerabilityScore * 100,
        floodDepthCm: Math.round(loc.floodDepthMeters * 100),
      })),
    [locations]
  );

  const corridorStats = useMemo(
    () => [
      {
        name: 'Passable',
        value: corridors.filter((c) => c.status === 'passable').length,
        color: '#53C99A',
      },
      {
        name: 'Restricted',
        value: corridors.filter((c) => c.status === 'restricted').length,
        color: '#E9AE58',
      },
      {
        name: 'Blocked',
        value: corridors.filter((c) => c.status === 'blocked').length,
        color: '#EF6464',
      },
    ],
    [corridors]
  );

  const fleetUtilizationData = useMemo(
    () =>
      vehicles.map((v) => ({
        id: v.id,
        callSign: v.callSign,
        shortCode: v.id,
        usedKg: v.currentLoadKg,
        capacityKg: v.maxWeightKg,
      })),
    [vehicles]
  );

  const deliveryStats = useMemo(
    () => ({
      delivered: deliveries.filter((d) => d.status === 'delivered').length,
      inTransit: deliveries.filter((d) => d.status === 'in_transit').length,
      dispatched: deliveries.filter((d) => d.status === 'dispatched').length,
      pending: deliveries.filter((d) => d.status === 'pending').length,
    }),
    [deliveries]
  );

  const swarmSummary = useMemo(() => {
    const completed = swarmRuns.filter((r) => r.status === 'COMPLETED').length;
    const review = swarmRuns.filter(
      (r) => r.status === 'NEEDS_HUMAN_REVIEW'
    ).length;
    const avgDurationMs =
      swarmRuns.length > 0
        ? Math.round(
            swarmRuns.reduce((sum, r) => sum + r.duration_ms, 0) /
              swarmRuns.length
          )
        : 0;
    return {
      total: swarmRuns.length,
      completed,
      review,
      avgDurationMs,
    };
  }, [swarmRuns]);

  const bars3D: AnalyticsBarDatum[] = useMemo(() => {
    if (dataset === 'supplies') {
      return supplyChartData.map((row) => ({
        id: `sup-${row.category}`,
        group: 'Supply Stock Comparison',
        label: row.category,
        primaryLabel: 'Available Units',
        primaryValue: row.available,
        secondaryLabel: 'Reserved Units',
        secondaryValue: row.reserved,
        primaryColor: '#38D6C3',
        secondaryColor: '#E9AE58',
      }));
    }
    if (dataset === 'fleet') {
      return fleetUtilizationData.map((row) => ({
        id: `veh-${row.id}`,
        group: 'Fleet Payload Utilization',
        label: row.shortCode,
        primaryLabel: 'Current Load (kg)',
        primaryValue: row.usedKg,
        secondaryLabel: 'Max Capacity (kg)',
        secondaryValue: row.capacityKg,
        primaryColor: '#4A9EFF',
        secondaryColor: '#53C99A',
      }));
    }
    return locationChartData.map((row) => ({
      id: `loc-${row.id}`,
      group: 'Affected Zone Exposure',
      label: row.zone,
      primaryLabel: 'Affected Population',
      primaryValue: row.affectedPopulation,
      secondaryLabel: 'Vulnerability x100',
      secondaryValue: row.vulnerabilityScaled,
      primaryColor: '#EF6464',
      secondaryColor: '#E9AE58',
    }));
  }, [dataset, supplyChartData, fleetUtilizationData, locationChartData]);

  useEffect(() => {
    setSelectedBar((prev) =>
      prev ? (bars3D.find((b) => b.id === prev.id) ?? null) : null
    );
  }, [bars3D]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#203849] bg-[#0B1B2A] px-4 py-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#F0F6FA]">
            Operational Readiness & Spatial Analytics (DEMO)
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#9DB1BF]">
          <span>Deliveries:</span>
          <span className="font-mono font-bold text-[#38D6C3]">
            {deliveries.length}
          </span>
          <span className="text-[#6F8796]">|</span>
          <span>Completed:</span>
          <span className="font-mono font-bold text-[#53C99A]">
            {deliveryStats.delivered}
          </span>
          <StatusBadge variant="demo" />
        </div>
      </div>

      <SceneViewport
        title="3D Spatial Resource & Impact Matrix (DEMO)"
        subtitle="Inspect supply stock vs demand, fleet payload headroom, and flood-zone exposure in 3D space."
        badgeLabel="3D DATA"
        heightClass="h-[360px]"
        toolbarExtra={
          <div
            role="group"
            aria-label="3D analytics dataset selector"
            className="flex flex-wrap items-center gap-1 rounded border border-[#203849] bg-[#07111D] p-0.5"
          >
            {(
              [
                { id: 'supplies', label: 'Supply vs Reserved' },
                { id: 'fleet', label: 'Fleet Load vs Capacity' },
                { id: 'zones', label: 'Flood Zone Impact' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDataset(opt.id)}
                aria-pressed={dataset === opt.id}
                className={`rounded px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#38D6C3] ${
                  dataset === opt.id
                    ? 'bg-[#102535] text-[#38D6C3]'
                    : 'text-[#9DB1BF] hover:text-[#F0F6FA]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
        render3D={({ cameraResetTick, onWebGLUnavailable }) => (
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center bg-[#07111D] text-xs text-[#9DB1BF]">
                Initializing 3D spatial analytics canvas...
              </div>
            }
          >
            <AnalyticsCanvasWebGL
              bars={bars3D}
              cameraResetTick={cameraResetTick}
              onSelectBar={setSelectedBar}
              onWebGLUnavailable={onWebGLUnavailable}
            />
          </Suspense>
        )}
        fallback2D={
          <div className="flex h-full flex-col justify-between bg-[#07111D] p-4">
            <div className="flex items-center justify-between text-xs text-[#9DB1BF]">
              <span className="flex items-center gap-1.5 font-medium text-[#F0F6FA]">
                <Layers className="h-3.5 w-3.5 text-[#38D6C3]" aria-hidden="true" />
                Accessible 2D Dataset View — {bars3D[0]?.group ?? 'Metrics'}
              </span>
              <span className="font-mono text-[10px]">DEMO DATA</span>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {bars3D.map((bar) => (
                <button
                  key={bar.id}
                  type="button"
                  onClick={() => setSelectedBar(bar)}
                  className={`rounded border p-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#38D6C3] ${
                    selectedBar?.id === bar.id
                      ? 'border-[#38D6C3] bg-[#102535]'
                      : 'border-[#203849] bg-[#0B1B2A] hover:border-[#38D6C3]/60'
                  }`}
                >
                  <p className="text-xs font-semibold text-[#F0F6FA]">
                    {bar.label}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px]">
                    <span className="text-[#9DB1BF]">{bar.primaryLabel}</span>
                    <span
                      className="font-mono font-bold"
                      style={{ color: bar.primaryColor }}
                    >
                      {bar.primaryValue.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[11px]">
                    <span className="text-[#9DB1BF]">{bar.secondaryLabel}</span>
                    <span
                      className="font-mono font-bold"
                      style={{ color: bar.secondaryColor }}
                    >
                      {bar.secondaryValue.toLocaleString()}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        }
        footerExtra={
          selectedBar ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-semibold text-[#F0F6FA]">
                  {selectedBar.label}
                </span>
                <span className="ml-2 text-[#9DB1BF]">
                  ({selectedBar.group})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 font-mono">
                <span style={{ color: selectedBar.primaryColor }}>
                  {selectedBar.primaryLabel}:{' '}
                  {selectedBar.primaryValue.toLocaleString()}
                </span>
                <span style={{ color: selectedBar.secondaryColor }}>
                  {selectedBar.secondaryLabel}:{' '}
                  {selectedBar.secondaryValue.toLocaleString()}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-[#9DB1BF]">
              Click any 3D bar pair to inspect exact values, or drag to orbit and inspect depth relationships.
            </p>
          )
        }
      />

      <section
        aria-label="AI and Swarm Execution Telemetry"
        className="rounded-lg border border-[#203849] bg-[#0B1B2A] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#4A9EFF]" aria-hidden="true" />
            <h3 className="text-xs font-semibold text-[#F0F6FA]">
              Agent Swarm & Gemini Execution Metrics
            </h3>
          </div>
          <span className="font-mono text-[10px] text-[#9DB1BF]">
            {connectionMode === 'backend_live'
              ? 'SQLITE BACKEND METRICS'
              : 'OFFLINE DEMO MODE'}
          </span>
        </div>

        {metricsError ? (
          <div className="mt-3 flex items-center gap-2 rounded border border-[#E9AE58]/40 bg-[#E9AE58]/10 px-3 py-2 text-xs text-[#E9AE58]">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{metricsError}</span>
          </div>
        ) : null}

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded border border-[#203849] bg-[#102535] p-3">
            <p className="text-[11px] text-[#9DB1BF]">Swarm Runs Recorded</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#F0F6FA]">
              {swarmSummary.total}
            </p>
            <p className="mt-0.5 text-[10px] text-[#9DB1BF]">
              {swarmSummary.completed} completed · {swarmSummary.review} review
            </p>
          </div>
          <div className="rounded border border-[#203849] bg-[#102535] p-3">
            <p className="text-[11px] text-[#9DB1BF]">Avg Swarm Duration</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#38D6C3]">
              {swarmSummary.avgDurationMs} ms
            </p>
            <p className="mt-0.5 text-[10px] text-[#9DB1BF]">
              Real backend execution timing
            </p>
          </div>
          <div className="rounded border border-[#203849] bg-[#102535] p-3">
            <p className="text-[11px] text-[#9DB1BF]">AI Requests Logged</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#4A9EFF]">
              {aiUsage ? aiUsage.total_requests : 0}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[10px] text-[#9DB1BF]">
              <Bot className="h-3 w-3" aria-hidden="true" />
              {aiUsage
                ? `${aiUsage.gemini_success_count} Gemini / ${aiUsage.fallback_count} fallback`
                : 'Backend offline'}
            </p>
          </div>
          <div className="rounded border border-[#203849] bg-[#102535] p-3">
            <p className="text-[11px] text-[#9DB1BF]">Gemini Avg Latency</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#E9AE58]">
              {aiUsage ? `${Math.round(aiUsage.average_latency_ms)} ms` : '—'}
            </p>
            <p className="mt-0.5 text-[10px] text-[#9DB1BF]">
              {aiUsage
                ? `${aiUsage.total_tokens.toLocaleString()} total tokens`
                : 'No live telemetry'}
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section
          aria-label="Supply Stock by Category Chart"
          className="rounded-lg border border-[#203849] bg-[#0B1B2A] p-4"
        >
          <h3 className="text-xs font-semibold text-[#F0F6FA]">
            Available vs Reserved Supplies by Category (DEMO)
          </h3>
          <p className="mt-1 text-[11px] text-[#9DB1BF]">
            Updates dynamically as dispatches reserve or deliver relief stock.
          </p>
          <div className="mt-3 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={supplyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#203849" />
                <XAxis dataKey="category" stroke="#9DB1BF" fontSize={11} />
                <YAxis stroke="#9DB1BF" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#102535',
                    borderColor: '#203849',
                    color: '#F0F6FA',
                  }}
                />
                <Legend />
                <Bar
                  dataKey="available"
                  name="Available Units"
                  fill="#38D6C3"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="reserved"
                  name="Reserved Units"
                  fill="#E9AE58"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section
          aria-label="Fleet Payload Capacity Chart"
          className="rounded-lg border border-[#203849] bg-[#0B1B2A] p-4"
        >
          <h3 className="text-xs font-semibold text-[#F0F6FA]">
            Fleet Payload Load vs Max Capacity (kg) (DEMO)
          </h3>
          <p className="mt-1 text-[11px] text-[#9DB1BF]">
            Active cargo weight compared against each vehicle&apos;s maximum payload limit.
          </p>
          <div className="mt-3 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fleetUtilizationData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#203849" />
                <XAxis dataKey="shortCode" stroke="#9DB1BF" fontSize={11} />
                <YAxis stroke="#9DB1BF" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#102535',
                    borderColor: '#203849',
                    color: '#F0F6FA',
                  }}
                />
                <Legend />
                <Bar
                  dataKey="usedKg"
                  name="Current Load (kg)"
                  fill="#4A9EFF"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="capacityKg"
                  name="Max Capacity (kg)"
                  fill="#203849"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section
          aria-label="Affected Zone Impact Chart"
          className="rounded-lg border border-[#203849] bg-[#0B1B2A] p-4"
        >
          <h3 className="text-xs font-semibold text-[#F0F6FA]">
            Affected Population by Flood Zone (3 DEMO Locations)
          </h3>
          <div className="mt-3 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={locationChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#203849" />
                <XAxis dataKey="zone" stroke="#9DB1BF" fontSize={11} />
                <YAxis stroke="#9DB1BF" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#102535',
                    borderColor: '#203849',
                    color: '#F0F6FA',
                  }}
                />
                <Legend />
                <Bar
                  dataKey="affectedPopulation"
                  name="Affected Residents"
                  fill="#EF6464"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section
          aria-label="Corridor Accessibility Breakdown"
          className="rounded-lg border border-[#203849] bg-[#0B1B2A] p-4"
        >
          <h3 className="text-xs font-semibold text-[#F0F6FA]">
            Road Corridor Safety & Delivery Status Breakdown (DEMO)
          </h3>
          <div className="mt-3 grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={corridorStats}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={80}
                    paddingAngle={4}
                  >
                    {corridorStats.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#102535',
                      borderColor: '#203849',
                      color: '#F0F6FA',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-3">
              <ul className="space-y-2 text-xs">
                {corridorStats.map((stat) => (
                  <li
                    key={stat.name}
                    className="flex items-center justify-between rounded border border-[#203849] bg-[#102535] px-3 py-2"
                  >
                    <span className="flex items-center gap-2 text-[#F0F6FA]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: stat.color }}
                        aria-hidden="true"
                      />
                      {stat.name}
                    </span>
                    <span className="font-mono font-bold text-[#F0F6FA]">
                      {stat.value} routes
                    </span>
                  </li>
                ))}
              </ul>
              <div className="rounded border border-[#203849] bg-[#102535] px-3 py-2 text-[11px] text-[#9DB1BF]">
                Deliveries: <strong className="text-[#53C99A]">{deliveryStats.delivered}</strong> delivered,{' '}
                <strong className="text-[#38D6C3]">{deliveryStats.inTransit}</strong> in transit,{' '}
                <strong className="text-[#4A9EFF]">{deliveryStats.dispatched}</strong> dispatched,{' '}
                <strong className="text-[#E9AE58]">{deliveryStats.pending}</strong> pending
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
