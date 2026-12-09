import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Bot,
  Boxes,
  CheckCircle2,
  Clock,
  Flame,
  MapPin,
  PackageCheck,
  PanelRightClose,
  PanelRightOpen,
  Truck,
  Users,
} from 'lucide-react';
import { KpiCard } from '@/components/KpiCard';
import { StatusBadge } from '@/components/StatusBadge';
import { TerrainMap3D } from '@/components/TerrainMap3D';
import type { TerrainInspectItem } from '@/components/three/TerrainMapLibre3D';
import { formatNumber, formatTime } from '@/lib/utils';
import { fetchSwarmRunsApi } from '@/services/api';
import { useEmergency } from '@/state/EmergencyContext';
import type { PageId, SwarmRunOut, TimelineEvent } from '@/types/emergency';

interface OverviewPageProps {
  onNavigate: (page: PageId) => void;
}

export function OverviewPage({ onNavigate }: OverviewPageProps) {
  const {
    kpis,
    locations,
    incidents,
    suppliers,
    supplyItems,
    vehicles,
    corridors,
    deliveries,
    timelineEvents,
    agents,
    connectionMode,
  } = useEmergency();

  const [timelineFilter, setTimelineFilter] = useState<'all' | TimelineEvent['category']>('all');
  const [latestSwarmRun, setLatestSwarmRun] = useState<SwarmRunOut | null>(null);
  const [intelPanelOpen, setIntelPanelOpen] = useState(true);
  const [selectedMapFeature, setSelectedMapFeature] =
    useState<TerrainInspectItem | null>(null);

  useEffect(() => {
    if (connectionMode !== 'backend_live') return;
    let active = true;
    fetchSwarmRunsApi()
      .then((runs) => {
        if (active) setLatestSwarmRun(runs[0] ?? null);
      })
      .catch(() => {
        // Silent fallback if swarm endpoint unavailable
      });
    return () => {
      active = false;
    };
  }, [connectionMode]);

  const totalAffectedPopulation = useMemo(
    () => locations.reduce((sum, loc) => sum + loc.affectedPopulation, 0),
    [locations]
  );

  const availableVehicleCount = useMemo(
    () => vehicles.filter((v) => v.status === 'available').length,
    [vehicles]
  );

  const severityCounts = useMemo(
    () => ({
      critical: incidents.filter((i) => i.severity === 'critical' && i.status !== 'contained').length,
      high: incidents.filter((i) => i.severity === 'high' && i.status !== 'contained').length,
      moderate: incidents.filter((i) => i.severity === 'moderate' && i.status !== 'contained').length,
      low: incidents.filter((i) => i.severity === 'low' && i.status !== 'contained').length,
    }),
    [incidents]
  );

  const filteredEvents =
    timelineFilter === 'all'
      ? timelineEvents
      : timelineEvents.filter((e) => e.category === timelineFilter);

  const criticalIncidentsList = useMemo(
    () => incidents.filter((i) => i.severity === 'critical' && i.status !== 'contained'),
    [incidents]
  );

  return (
    <div className="space-y-5">
      {/* Compact Command KPI Strip */}
      <section aria-label="Command Center Key Metrics">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <KpiCard
            label="Active Emergencies (DEMO)"
            value={kpis.activeEmergencies}
            subtitle={`${severityCounts.high} high • ${severityCounts.moderate} mod`}
            tone="amber"
            Icon={Flame}
          />
          <KpiCard
            label="Critical Incidents (DEMO)"
            value={kpis.criticalIncidents}
            subtitle={`${formatNumber(totalAffectedPopulation)} residents in zones`}
            tone="red"
            Icon={AlertOctagon}
          />
          <KpiCard
            label="Available Supplies (DEMO)"
            value={kpis.availableSupplies}
            subtitle="Across 5 supplier hubs"
            tone="blue"
            Icon={Boxes}
          />
          <KpiCard
            label="Active Vehicles (DEMO)"
            value={kpis.activeVehicles}
            subtitle={`${availableVehicleCount} ready for dispatch`}
            tone="teal"
            Icon={Truck}
          />
          <KpiCard
            label="Pending Deliveries (DEMO)"
            value={kpis.pendingDeliveries}
            subtitle="Staged / en route"
            tone="amber"
            Icon={Clock}
          />
          <KpiCard
            label="Completed Deliveries (DEMO)"
            value={kpis.completedDeliveries}
            subtitle="Verified drops"
            tone="green"
            Icon={PackageCheck}
          />
        </div>
      </section>

      {/* Primary 3D Telangana Command Map + Collapsible Operational Intelligence Panel */}
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => setIntelPanelOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 rounded border border-[#203849] bg-[#0C1C2B] px-3 py-1.5 text-xs font-medium text-[#9DB1BF] transition hover:border-[#38D6C3]/50 hover:text-[#F0F6FA]"
        >
          {intelPanelOpen ? (
            <>
              <PanelRightClose className="h-3.5 w-3.5 text-[#38D6C3]" aria-hidden="true" />
              Expand Map Full Width
            </>
          ) : (
            <>
              <PanelRightOpen className="h-3.5 w-3.5 text-[#38D6C3]" aria-hidden="true" />
              Show Operational Intel Panel
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className={intelPanelOpen ? 'xl:col-span-8' : 'xl:col-span-12'}>
          <TerrainMap3D
            mode="overview"
            title="Telangana 3D Emergency Operations Map"
            heightClass="h-[460px] sm:h-[560px]"
            locations={locations}
            incidents={incidents}
            suppliers={suppliers}
            supplyItems={supplyItems}
            vehicles={vehicles}
            corridors={corridors}
            deliveries={deliveries}
            onSelectInspect={setSelectedMapFeature}
            overlayBanner={
              <div className="rounded-lg border border-[#203849] bg-[#081522]/90 px-3.5 py-2.5 backdrop-blur">
                <p className="text-xs font-bold tracking-wider text-[#F0F6FA]">
                  RESQNET AI
                </p>
                <p className="font-mono text-[10px] tracking-widest text-[#38D6C3]">
                  TELANGANA EMERGENCY RESPONSE COMMAND
                </p>
                <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-[10px] text-[#9DB1BF]">
                  <span>Incidents: {kpis.activeEmergencies}</span>
                  <span>Pop: {formatNumber(totalAffectedPopulation)}</span>
                  <span>Ready Fleet: {availableVehicleCount}</span>
                  <span className="text-[#38D6C3]">
                    Swarm: {latestSwarmRun ? latestSwarmRun.status : 'STANDBY'}
                  </span>
                </div>
              </div>
            }
          />
        </div>

        {/* Right Collapsible Operational Intelligence Column */}
        {intelPanelOpen && (
          <div className="flex flex-col gap-4 xl:col-span-4">
            {selectedMapFeature && (
              <section
                aria-label="Selected Operational Asset Telemetry"
                className="ops-depth-card rounded-lg border border-[#38D6C3]/50 bg-[#0C1C2B] p-4"
              >
                <div className="flex items-start justify-between gap-2 border-b border-[#203849] pb-2">
                  <div>
                    <span className="font-mono text-[10px] font-semibold uppercase text-[#38D6C3]">
                      Selected {selectedMapFeature.kind} • {selectedMapFeature.id}
                    </span>
                    <h2 className="text-xs font-semibold text-[#F0F6FA]">
                      {selectedMapFeature.title}
                    </h2>
                    <p className="font-mono text-[11px] text-[#9DB1BF]">
                      {selectedMapFeature.subtitle}
                    </p>
                  </div>
                </div>
                <dl className="mt-2.5 space-y-1 text-xs">
                  {selectedMapFeature.metrics.map((m) => (
                    <div key={m.label} className="flex justify-between gap-2">
                      <dt className="text-[#9DB1BF]">{m.label}:</dt>
                      <dd className="text-right font-mono text-[#F0F6FA]">{m.value}</dd>
                    </div>
                  ))}
                </dl>
                {selectedMapFeature.detailList && selectedMapFeature.detailList.length > 0 && (
                  <ul className="mt-2.5 space-y-1 border-t border-[#203849] pt-2 text-[11px]">
                    {selectedMapFeature.detailList.map((d) => (
                      <li
                        key={d.label}
                        className="flex justify-between gap-2 rounded bg-[#102535] px-2 py-1"
                      >
                        <span className="text-[#9DB1BF]">{d.label}</span>
                        <span className="text-right font-mono text-[#F0F6FA]">{d.value}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            <section
              aria-label="Incident Severity Overview"
              className="ops-depth-card rounded-lg border border-[#203849] bg-[#0C1C2B] p-4"
            >
            <div className="flex items-center justify-between border-b border-[#203849] pb-2.5">
              <h2 className="text-xs font-semibold text-[#F0F6FA]">
                Incident Severity & Impact
              </h2>
              <span className="inline-flex items-center gap-1 font-mono text-xs text-[#9DB1BF]">
                <Users className="h-3.5 w-3.5 text-[#38D6C3]" aria-hidden="true" />
                {formatNumber(totalAffectedPopulation)} affected
              </span>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-2 text-center font-mono text-xs">
              <div className="rounded border border-[#EF6464]/40 bg-[#EF6464]/10 p-2">
                <p className="text-[10px] text-[#9DB1BF]">CRIT</p>
                <p className="text-base font-bold text-[#EF6464]">
                  {severityCounts.critical}
                </p>
              </div>
              <div className="rounded border border-[#E9AE58]/40 bg-[#E9AE58]/10 p-2">
                <p className="text-[10px] text-[#9DB1BF]">HIGH</p>
                <p className="text-base font-bold text-[#E9AE58]">
                  {severityCounts.high}
                </p>
              </div>
              <div className="rounded border border-[#4A9EFF]/40 bg-[#4A9EFF]/10 p-2">
                <p className="text-[10px] text-[#9DB1BF]">MOD</p>
                <p className="text-base font-bold text-[#4A9EFF]">
                  {severityCounts.moderate}
                </p>
              </div>
              <div className="rounded border border-[#203849] bg-[#102535] p-2">
                <p className="text-[10px] text-[#9DB1BF]">LOW</p>
                <p className="text-base font-bold text-[#9DB1BF]">
                  {severityCounts.low}
                </p>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#EF6464]">
                  Critical Alerts ({criticalIncidentsList.length})
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('incidents')}
                  className="text-xs font-medium text-[#38D6C3] hover:underline"
                >
                  Triage Queue
                </button>
              </div>
              {criticalIncidentsList.length === 0 ? (
                <p className="text-xs text-[#9DB1BF]">No open critical alerts.</p>
              ) : (
                criticalIncidentsList.map((inc) => (
                  <div
                    key={inc.id}
                    className="rounded border border-[#EF6464]/35 bg-[#102535] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#EF6464]">
                        {inc.id}
                      </span>
                      <StatusBadge variant={inc.status} />
                    </div>
                    <p className="mt-1 font-medium text-[#F0F6FA]">{inc.title}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-[#9DB1BF]">
                      {inc.allocatedUnits}/{inc.requiredUnits} {inc.requiredCategory} units
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>

          <section
            aria-label="AI Agent Swarm Activity Panel"
            className="ops-depth-card flex flex-1 flex-col rounded-lg border border-[#203849] bg-[#0C1C2B] p-4"
          >
            <div className="flex items-center justify-between border-b border-[#203849] pb-2.5">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
                <h2 className="text-xs font-semibold text-[#F0F6FA]">
                  Agent Activity Panel
                </h2>
              </div>
              <StatusBadge variant="demo" />
            </div>

            <div className="mt-3 rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#9DB1BF]">Latest Swarm Run:</span>
                <span className="font-mono font-semibold text-[#38D6C3]">
                  {latestSwarmRun ? `${latestSwarmRun.id} (${latestSwarmRun.status})` : 'No run executed'}
                </span>
              </div>
            </div>

            <ul className="mt-3 flex-1 space-y-2">
              {agents.map((agent) => (
                <li
                  key={agent.id}
                  className="flex items-center justify-between gap-2 rounded border border-[#203849] bg-[#102535] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#F0F6FA]">
                      {agent.name}
                    </p>
                    <p className="truncate text-[11px] text-[#9DB1BF]">{agent.role}</p>
                  </div>
                  <StatusBadge variant={agent.status} />
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => onNavigate('agents')}
              className="mt-3 inline-flex items-center justify-center gap-1.5 rounded border border-[#38D6C3]/40 bg-[#102535] px-3 py-2 text-xs font-semibold text-[#38D6C3] transition hover:bg-[#38D6C3]/10"
            >
              Open 3D Agent Swarm Environment
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </section>
        </div>
        )}
      </div>

      {/* Bottom Operational Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section
          aria-label="Affected Flood Locations"
          className="ops-depth-card rounded-lg border border-[#203849] bg-[#0B1B2A] p-4 lg:col-span-4"
        >
          <div className="mb-3 flex items-center justify-between border-b border-[#203849] pb-2.5">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#EF6464]" aria-hidden="true" />
              <h2 className="text-xs font-semibold text-[#F0F6FA]">
                Affected Locations (3 DEMO Zones)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('incidents')}
              className="text-xs font-medium text-[#38D6C3] hover:underline"
            >
              View All
            </button>
          </div>

          <div className="divide-y divide-[#203849]">
            {locations.map((loc) => (
              <article key={loc.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#F0F6FA]">{loc.name}</p>
                    <p className="font-mono text-[11px] text-[#9DB1BF]">
                      {loc.zoneCode} • {loc.coordinates.lat.toFixed(3)}, {loc.coordinates.lng.toFixed(3)}
                    </p>
                  </div>
                  <StatusBadge
                    variant={loc.floodDepthMeters >= 2.0 ? 'critical' : 'high'}
                    customLabel={`${loc.floodDepthMeters}m`}
                  />
                </div>
                <p className="mt-1 text-[11px] text-[#9DB1BF]">{loc.hazardSummary}</p>
                <div className="mt-1.5 flex gap-4 font-mono text-[11px] text-[#9DB1BF]">
                  <span>Pop: {formatNumber(loc.affectedPopulation)}</span>
                  <span>Vuln: {loc.vulnerabilityScore}/10</span>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section
          aria-label="Recent Deliveries"
          className="ops-depth-card rounded-lg border border-[#203849] bg-[#0B1B2A] p-4 lg:col-span-4"
        >
          <div className="mb-3 flex items-center justify-between border-b border-[#203849] pb-2.5">
            <div className="flex items-center gap-2">
              <PackageCheck className="h-4 w-4 text-[#53C99A]" aria-hidden="true" />
              <h2 className="text-xs font-semibold text-[#F0F6FA]">
                Recent Deliveries (DEMO)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('deliveries')}
              className="text-xs font-medium text-[#38D6C3] hover:underline"
            >
              Manage Dispatch
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#203849] text-[11px] text-[#9DB1BF]">
                  <th className="py-2 pr-2">Run</th>
                  <th className="py-2 pr-2">Cargo</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#203849]">
                {deliveries.slice(0, 5).map((del) => (
                  <tr key={del.id}>
                    <td className="py-2.5 pr-2 font-mono text-[#38D6C3]">{del.id}</td>
                    <td className="py-2.5 pr-2">
                      <p className="font-medium text-[#F0F6FA]">
                        {del.quantity} {del.category}
                      </p>
                      <p className="font-mono text-[11px] text-[#9DB1BF]">
                        {del.vehicleId} • {del.routeId}
                      </p>
                    </td>
                    <td className="py-2.5 text-right">
                      <StatusBadge variant={del.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section
          aria-label="Emergency Activity Timeline"
          className="ops-depth-card rounded-lg border border-[#203849] bg-[#0B1B2A] p-4 lg:col-span-4"
        >
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#203849] pb-2.5">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
              <h2 className="text-xs font-semibold text-[#F0F6FA]">
                Emergency Activity Timeline (DEMO)
              </h2>
            </div>

            <select
              value={timelineFilter}
              onChange={(e) =>
                setTimelineFilter(e.target.value as 'all' | TimelineEvent['category'])
              }
              aria-label="Filter timeline events"
              className="rounded border border-[#203849] bg-[#102535] px-2 py-1 text-xs text-[#F0F6FA]"
            >
              <option value="all">All</option>
              <option value="incident">Incidents</option>
              <option value="hazard">Hazards</option>
              <option value="allocation">Allocations</option>
              <option value="dispatch">Dispatches</option>
              <option value="delivery">Deliveries</option>
            </select>
          </div>

          <ol className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {filteredEvents.map((evt) => (
              <li
                key={evt.id}
                className="flex gap-2.5 rounded border border-[#203849] bg-[#102535] p-2.5"
              >
                <div className="mt-0.5 shrink-0">
                  {evt.severity === 'success' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#53C99A]" aria-hidden="true" />
                  ) : evt.severity === 'critical' ? (
                    <AlertOctagon className="h-3.5 w-3.5 text-[#EF6464]" aria-hidden="true" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 text-[#38D6C3]" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-medium text-[#F0F6FA]">
                      {evt.title}
                    </p>
                    <time
                      dateTime={evt.timestamp}
                      className="shrink-0 font-mono text-[10px] text-[#9DB1BF]"
                    >
                      {formatTime(evt.timestamp)}
                    </time>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#9DB1BF]">{evt.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
