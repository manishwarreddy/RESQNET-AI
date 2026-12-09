import { useMemo, useState } from 'react';
import { AlertTriangle, Plus, Search } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { TerrainMap3D } from '@/components/TerrainMap3D';
import { rankIncidentsByPriority } from '@/domain/allocation';
import { formatNumber, formatTime } from '@/lib/utils';
import { type ActionResult, useEmergency } from '@/state/EmergencyContext';
import type {
  IncidentStatus,
  PageId,
  SeverityLevel,
  SupplyCategory,
} from '@/types/emergency';

interface IncidentsPageProps {
  onFeedback: (res: ActionResult) => void;
  onNavigate: (page: PageId) => void;
}

export function IncidentsPage({ onFeedback, onNavigate }: IncidentsPageProps) {
  const {
    incidents,
    locations,
    suppliers,
    supplyItems,
    vehicles,
    corridors,
    deliveries,
    timelineEvents,
    addIncident,
    updateIncidentStatus,
  } = useEmergency();

  const [query, setQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | SeverityLevel>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | IncidentStatus>('all');
  const [showNewForm, setShowNewForm] = useState(false);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>(
    incidents[0]?.id ?? 'INC-201'
  );

  const [title, setTitle] = useState('');
  const [locationId, setLocationId] = useState(locations[0]?.id ?? 'LOC-01');
  const [severity, setSeverity] = useState<SeverityLevel>('high');
  const [affectedPeople, setAffectedPeople] = useState('500');
  const [requiredCategory, setRequiredCategory] = useState<SupplyCategory>('Water');
  const [requiredUnits, setRequiredUnits] = useState('25');
  const [description, setDescription] = useState('');

  const locationMap = useMemo(
    () => new Map(locations.map((loc) => [loc.id, loc])),
    [locations]
  );

  const rankedIncidents = useMemo(
    () => rankIncidentsByPriority(incidents, locations),
    [incidents, locations]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rankedIncidents.filter(({ incident }) => {
      if (severityFilter !== 'all' && incident.severity !== severityFilter) {
        return false;
      }
      if (statusFilter !== 'all' && incident.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const locName = locationMap.get(incident.locationId)?.name.toLowerCase() ?? '';
      return (
        incident.id.toLowerCase().includes(q) ||
        incident.title.toLowerCase().includes(q) ||
        incident.description.toLowerCase().includes(q) ||
        locName.includes(q)
      );
    });
  }, [rankedIncidents, query, severityFilter, statusFilter, locationMap]);

  const activeSelection = useMemo(
    () =>
      filtered.find((r) => r.incident.id === selectedIncidentId) ??
      filtered[0] ??
      null,
    [filtered, selectedIncidentId]
  );

  const focusedLocation = activeSelection
    ? locationMap.get(activeSelection.incident.locationId) ?? null
    : null;

  async function handleCreateIncident(e: React.FormEvent) {
    e.preventDefault();
    const res = await addIncident({
      title,
      locationId,
      severity,
      affectedPeople: Number(affectedPeople),
      requiredCategory,
      requiredUnits: Number(requiredUnits),
      description,
    });
    onFeedback(res);
    if (res.ok) {
      setTitle('');
      setDescription('');
      setShowNewForm(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <section
        aria-label="Incident Search and Filters"
        className="flex flex-col gap-3 rounded-lg border border-[#203849] bg-[#0B1B2A] p-4 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9DB1BF]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search incidents, IDs, or flood zones..."
              aria-label="Search incidents"
              className="w-full rounded border border-[#203849] bg-[#102535] py-2 pl-9 pr-3 text-xs text-[#F0F6FA] placeholder:text-[#6F8796]"
            />
          </div>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | SeverityLevel)}
            aria-label="Filter by severity"
            className="rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="moderate">Moderate</option>
            <option value="low">Low</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | IncidentStatus)}
            aria-label="Filter by incident status"
            className="rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="responding">Responding</option>
            <option value="contained">Contained</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowNewForm((prev) => !prev)}
          className="inline-flex items-center justify-center gap-1.5 rounded bg-[#38D6C3] px-3.5 py-2 text-xs font-bold text-[#07111D] transition hover:bg-[#52E0CF]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {showNewForm ? 'Close Form' : 'Log Simulated Incident (DEMO)'}
        </button>
      </section>

      {showNewForm && (
        <section
          aria-label="Log Simulated Flood Incident"
          className="rounded-lg border border-[#38D6C3]/45 bg-[#0B1B2A] p-5"
        >
          <h2 className="text-sm font-semibold text-[#38D6C3]">
            Log Simulated Flood Incident (DEMO)
          </h2>
          <form onSubmit={handleCreateIncident} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="inc-title" className="block text-xs font-medium text-[#9DB1BF]">
                Incident Title
              </label>
              <input
                id="inc-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Ward 4 Substation Flood Perimeter Breach"
                className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
              />
            </div>

            <div>
              <label htmlFor="inc-location" className="block text-xs font-medium text-[#9DB1BF]">
                Affected Location (DEMO)
              </label>
              <select
                id="inc-location"
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
              >
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="inc-severity" className="block text-xs font-medium text-[#9DB1BF]">
                Severity Level
              </label>
              <select
                id="inc-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="moderate">Moderate</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div>
              <label htmlFor="inc-category" className="block text-xs font-medium text-[#9DB1BF]">
                Required Supply Category
              </label>
              <select
                id="inc-category"
                value={requiredCategory}
                onChange={(e) => setRequiredCategory(e.target.value as SupplyCategory)}
                className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
              >
                <option value="Medical">Medical</option>
                <option value="Water">Water</option>
                <option value="Food">Food</option>
                <option value="Shelter">Shelter</option>
                <option value="Power & Comms">Power & Comms</option>
              </select>
            </div>

            <div>
              <label htmlFor="inc-people" className="block text-xs font-medium text-[#9DB1BF]">
                Affected People
              </label>
              <input
                id="inc-people"
                type="number"
                min={1}
                required
                value={affectedPeople}
                onChange={(e) => setAffectedPeople(e.target.value)}
                className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 font-mono text-xs text-[#F0F6FA]"
              />
            </div>

            <div>
              <label htmlFor="inc-units" className="block text-xs font-medium text-[#9DB1BF]">
                Required Supply Units
              </label>
              <input
                id="inc-units"
                type="number"
                min={1}
                required
                value={requiredUnits}
                onChange={(e) => setRequiredUnits(e.target.value)}
                className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 font-mono text-xs text-[#F0F6FA]"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="inc-desc" className="block text-xs font-medium text-[#9DB1BF]">
                Situation Description
              </label>
              <textarea
                id="inc-desc"
                rows={2}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe flood impact, access constraints, and immediate supply need..."
                className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
              />
            </div>

            <div className="flex justify-end gap-2 md:col-span-2">
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="rounded border border-[#203849] bg-[#102535] px-3.5 py-1.5 text-xs text-[#9DB1BF] hover:text-[#F0F6FA]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded bg-[#38D6C3] px-4 py-1.5 text-xs font-bold text-[#07111D] hover:bg-[#52E0CF]"
              >
                Submit Incident
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 3D Disaster Situation Map + Incident Detail Side Panel */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <TerrainMap3D
            mode="incidents"
            title="3D Disaster Situation View"
            heightClass="h-[360px] sm:h-[420px]"
            locations={locations}
            incidents={incidents}
            suppliers={suppliers}
            supplyItems={supplyItems}
            vehicles={vehicles}
            corridors={corridors}
            deliveries={deliveries}
            selectedEntityId={focusedLocation?.id ?? null}
            focusCoord={focusedLocation?.coordinates ?? null}
          />
        </div>

        <aside
          aria-label="Selected Incident Investigation Panel"
          className="ops-depth-card flex flex-col justify-between rounded-lg border border-[#203849] bg-[#0B1B2A] p-4 xl:col-span-4"
        >
          {activeSelection ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#203849] pb-2.5">
                <span className="font-mono text-xs font-bold text-[#38D6C3]">
                  {activeSelection.incident.id} • FOCUSED ZONE
                </span>
                <StatusBadge variant={activeSelection.incident.severity} />
              </div>

              <h2 className="text-sm font-semibold text-[#F0F6FA]">
                {activeSelection.incident.title}
              </h2>
              <p className="text-xs text-[#9DB1BF]">
                {activeSelection.incident.description}
              </p>

              <dl className="grid grid-cols-2 gap-2.5 rounded border border-[#203849] bg-[#102535] p-3 text-xs">
                <div>
                  <dt className="text-[11px] text-[#9DB1BF]">Zone</dt>
                  <dd className="font-medium text-[#F0F6FA]">
                    {focusedLocation?.name ?? activeSelection.incident.locationId}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#9DB1BF]">Flood Depth</dt>
                  <dd className="font-mono font-bold text-[#EF6464]">
                    {focusedLocation ? `${focusedLocation.floodDepthMeters} m` : 'Unknown'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#9DB1BF]">Population Impact</dt>
                  <dd className="font-mono text-[#F0F6FA]">
                    {formatNumber(activeSelection.incident.affectedPeople)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#9DB1BF]">Priority Score</dt>
                  <dd className="font-mono font-bold text-[#38D6C3]">
                    {activeSelection.breakdown.totalScore}/100
                  </dd>
                </div>
              </dl>

              <div className="rounded border border-[#E9AE58]/40 bg-[#E9AE58]/10 p-3 text-xs text-[#F0F6FA]">
                <p className="inline-flex items-center gap-1.5 font-semibold text-[#E9AE58]">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Uncertainties & Telemetry Status
                </p>
                <p className="mt-1 text-[11px] text-[#9DB1BF]">
                  Live river gauge & rainfall forecasts are not connected; depth reflects recorded DEMO SQLite state.
                </p>
              </div>

              <div className="border-t border-[#203849] pt-2.5">
                <p className="mb-1.5 text-xs font-semibold text-[#F0F6FA]">
                  Recent Activity Events
                </p>
                <ul className="space-y-1.5 text-[11px] text-[#9DB1BF]">
                  {timelineEvents.slice(0, 3).map((evt) => (
                    <li key={evt.id} className="truncate font-mono">
                      [{formatTime(evt.timestamp)}] {evt.title}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#9DB1BF]">Select an incident below to inspect.</p>
          )}
        </aside>
      </div>

      {/* Prioritized Incident Queue */}
      <section
        aria-label="Prioritized Incident List"
        className="overflow-hidden rounded-lg border border-[#203849] bg-[#0B1B2A]"
      >
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#9DB1BF]">
            No DEMO incidents match the current search and filters.
          </div>
        ) : (
          <div className="divide-y divide-[#203849]">
            {filtered.map(({ incident, breakdown }) => {
              const loc = locationMap.get(incident.locationId);
              const fulfillmentPct = Math.min(
                100,
                Math.round((incident.allocatedUnits / Math.max(1, incident.requiredUnits)) * 100)
              );
              const isSelected = activeSelection?.incident.id === incident.id;

              return (
                <article
                  key={incident.id}
                  className={`p-4 transition ${
                    isSelected ? 'bg-[#102535]' : 'hover:bg-[#102535]/50'
                  }`}
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedIncidentId(incident.id)}
                          className="rounded border border-[#38D6C3]/40 bg-[#07111D] px-2 py-0.5 font-mono text-xs font-bold text-[#38D6C3] hover:bg-[#38D6C3]/15"
                        >
                          {incident.id} (Focus 3D)
                        </button>
                        <StatusBadge variant={incident.severity} />
                        <StatusBadge variant={incident.status} />
                        <span className="rounded border border-[#203849] bg-[#07111D] px-2 py-0.5 font-mono text-[11px] text-[#F0F6FA]">
                          Priority {breakdown.totalScore}/100
                        </span>
                      </div>
                      <h2 className="text-sm font-semibold text-[#F0F6FA]">
                        {incident.title}
                      </h2>
                      <p className="text-xs text-[#9DB1BF]">{incident.description}</p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {incident.status !== 'responding' && (
                        <button
                          type="button"
                          onClick={() =>
                            void updateIncidentStatus(incident.id, 'responding').then(
                              onFeedback
                            )
                          }
                          className="rounded border border-[#E9AE58]/45 bg-[#102535] px-2.5 py-1 text-xs font-medium text-[#E9AE58] hover:bg-[#E9AE58]/10"
                        >
                          Mark Responding
                        </button>
                      )}
                      {incident.status !== 'contained' && (
                        <button
                          type="button"
                          onClick={() =>
                            void updateIncidentStatus(incident.id, 'contained').then(
                              onFeedback
                            )
                          }
                          className="rounded border border-[#53C99A]/45 bg-[#102535] px-2.5 py-1 text-xs font-medium text-[#53C99A] hover:bg-[#53C99A]/10"
                        >
                          Mark Contained
                        </button>
                      )}
                      {incident.status === 'contained' && (
                        <button
                          type="button"
                          onClick={() =>
                            void updateIncidentStatus(incident.id, 'active').then(
                              onFeedback
                            )
                          }
                          className="rounded border border-[#EF6464]/45 bg-[#102535] px-2.5 py-1 text-xs font-medium text-[#EF6464] hover:bg-[#EF6464]/10"
                        >
                          Reopen Active
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigate('deliveries')}
                        className="rounded border border-[#38D6C3]/45 bg-[#102535] px-2.5 py-1 text-xs font-medium text-[#38D6C3] hover:bg-[#38D6C3]/10"
                      >
                        Dispatch Supplies
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
                    <div>
                      <span className="text-[11px] text-[#9DB1BF]">Zone</span>
                      <p className="font-medium text-[#F0F6FA]">
                        {loc?.name ?? incident.locationId}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#9DB1BF]">Affected</span>
                      <p className="font-mono text-[#F0F6FA]">
                        {formatNumber(incident.affectedPeople)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#9DB1BF]">Category</span>
                      <p className="font-medium text-[#38D6C3]">
                        {incident.requiredCategory}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#9DB1BF]">Reported</span>
                      <p className="font-mono text-[#F0F6FA]">
                        {formatTime(incident.reportedAt)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#9DB1BF]">
                        Allocation ({incident.allocatedUnits}/{incident.requiredUnits})
                      </span>
                      <div
                        role="progressbar"
                        aria-valuenow={fulfillmentPct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`Supply allocation progress for ${incident.id}`}
                        className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-[#07111D]"
                      >
                        <div
                          className="h-full bg-[#38D6C3] transition-all"
                          style={{ width: `${fulfillmentPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
