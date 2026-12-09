import { useMemo, useState } from 'react';
import { Navigation, Route } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { TerrainMap3D } from '@/components/TerrainMap3D';
import { findSafeRoutes } from '@/domain/routing';
import { type ActionResult, useEmergency } from '@/state/EmergencyContext';
import type { Coordinates, RoadStatus } from '@/types/emergency';

interface RouteIntelligencePageProps {
  onFeedback: (res: ActionResult) => void;
}

export function RouteIntelligencePage({ onFeedback }: RouteIntelligencePageProps) {
  const {
    corridors,
    suppliers,
    locations,
    supplyItems,
    vehicles,
    deliveries,
    updateCorridorStatus,
  } = useEmergency();

  const [selectedSupplier, setSelectedSupplier] = useState(suppliers[0]?.id ?? 'SUP-01');
  const [selectedLocation, setSelectedLocation] = useState(locations[0]?.id ?? 'LOC-01');
  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicles[0]?.id ?? 'VEH-01');
  const [statusFilter, setStatusFilter] = useState<'all' | RoadStatus>('all');
  const [selectedCorridorId, setSelectedCorridorId] = useState<string | null>(
    corridors[1]?.id ?? null
  );

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0],
    [vehicles, selectedVehicleId]
  );

  const evaluations = useMemo(() => {
    const clearance = selectedVehicle?.floodClearanceMeters ?? 0;
    return findSafeRoutes(corridors, selectedSupplier, selectedLocation, clearance);
  }, [corridors, selectedSupplier, selectedLocation, selectedVehicle]);

  const filteredCorridors = useMemo(() => {
    if (statusFilter === 'all') return corridors;
    return corridors.filter((c) => c.status === statusFilter);
  }, [corridors, statusFilter]);

  const focusCoord = useMemo<Coordinates | null>(() => {
    const cor = corridors.find((c) => c.id === selectedCorridorId);
    if (!cor || cor.path.length === 0) return null;
    const midIdx = Math.floor(cor.path.length / 2);
    return cor.path[midIdx] ?? cor.path[0] ?? null;
  }, [corridors, selectedCorridorId]);

  return (
    <div className="space-y-5">
      <section
        aria-label="Safe Corridor Evaluator"
        className="ops-depth-card rounded-lg border border-[#203849] bg-[#0B1B2A] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#203849] pb-2.5">
          <div className="flex items-center gap-2">
            <Navigation className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#F0F6FA]">
              Deterministic Safe Corridor Evaluator (Blocked-Road Avoidance)
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#9DB1BF]">
            Live traffic & GPS: unknown (DEMO network)
          </span>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div>
            <label htmlFor="route-sup" className="block text-xs font-medium text-[#9DB1BF]">
              Origin Supplier
            </label>
            <select
              id="route-sup"
              value={selectedSupplier}
              onChange={(e) => setSelectedSupplier(e.target.value)}
              className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} — {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="route-loc" className="block text-xs font-medium text-[#9DB1BF]">
              Destination Flood Zone
            </label>
            <select
              id="route-loc"
              value={selectedLocation}
              onChange={(e) => setSelectedLocation(e.target.value)}
              className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
            >
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.id} — {l.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="route-veh" className="block text-xs font-medium text-[#9DB1BF]">
              Vehicle Clearance Profile
            </label>
            <select
              id="route-veh"
              value={selectedVehicleId}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
              className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.callSign} ({v.floodClearanceMeters}m clearance)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3.5 space-y-2">
          {evaluations.length === 0 ? (
            <p className="rounded border border-[#203849] bg-[#102535] p-3 text-xs text-[#9DB1BF]">
              No direct DEMO corridor defined between this supplier and destination pair. Choose SUP-01 → LOC-01 or SUP-03 → LOC-02 to inspect blocked vs safe detours.
            </p>
          ) : (
            evaluations.map(({ corridor, isSafe, reason }) => (
              <div
                key={corridor.id}
                onClick={() => setSelectedCorridorId(corridor.id)}
                className={`cursor-pointer flex flex-col justify-between gap-2 rounded border p-3 transition sm:flex-row sm:items-center ${
                  isSafe
                    ? 'border-[#53C99A]/45 bg-[#53C99A]/10'
                    : 'border-[#EF6464]/45 bg-[#EF6464]/10'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#F0F6FA]">
                      {corridor.id}
                    </span>
                    <span className="text-xs font-semibold text-[#F0F6FA]">
                      {corridor.name}
                    </span>
                    <StatusBadge variant={corridor.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#F0F6FA]">{reason}</p>
                </div>
                <div className="shrink-0 text-right font-mono text-xs text-[#F0F6FA]">
                  <p>{corridor.distanceKm} km</p>
                  <p className="text-[#9DB1BF]">~{corridor.estimatedMinutes} min</p>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <TerrainMap3D
        mode="routes"
        title="3D Road Corridor & Hazard Environment"
        heightClass="h-[360px] sm:h-[420px]"
        locations={locations}
        suppliers={suppliers}
        supplyItems={supplyItems}
        vehicles={vehicles}
        corridors={corridors}
        deliveries={deliveries}
        selectedEntityId={selectedCorridorId}
        focusCoord={focusCoord}
      />

      <section
        aria-label="Road Corridor Status Matrix"
        className="rounded-lg border border-[#203849] bg-[#0B1B2A] p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Route className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#F0F6FA]">
              Corridor Hazard Matrix ({corridors.length} DEMO Segments)
            </h2>
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | RoadStatus)}
            aria-label="Filter corridors by status"
            className="rounded border border-[#203849] bg-[#102535] px-3 py-1.5 text-xs text-[#F0F6FA]"
          >
            <option value="all">All Corridors</option>
            <option value="passable">Passable</option>
            <option value="restricted">Restricted</option>
            <option value="blocked">Blocked</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#203849] text-[#9DB1BF]">
                <th className="py-2.5 pr-4">Corridor</th>
                <th className="py-2.5 pr-4">Origin → Zone</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">Min Clearance</th>
                <th className="py-2.5 pr-4">Hazard Assessment</th>
                <th className="py-2.5 text-right">Simulate Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#203849]">
              {filteredCorridors.map((cor) => (
                <tr
                  key={cor.id}
                  onClick={() => setSelectedCorridorId(cor.id)}
                  className={`cursor-pointer transition ${
                    selectedCorridorId === cor.id
                      ? 'bg-[#102535]'
                      : 'hover:bg-[#102535]/60'
                  }`}
                >
                  <td className="py-2.5 pr-4 font-medium text-[#F0F6FA]">
                    <span className="mr-2 font-mono text-[#38D6C3]">{cor.id}</span>
                    {cor.name}
                    <p className="font-mono text-[11px] text-[#9DB1BF]">
                      {cor.distanceKm} km • ~{cor.estimatedMinutes} min
                    </p>
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-[#9DB1BF]">
                    {cor.fromId} → {cor.toId}
                  </td>
                  <td className="py-2.5 pr-4">
                    <StatusBadge variant={cor.status} />
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-[#9DB1BF]">
                    {cor.minClearanceMeters} m
                  </td>
                  <td className="py-2.5 pr-4 text-[#9DB1BF]">{cor.hazardNote}</td>
                  <td className="py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex gap-1">
                      {(['passable', 'restricted', 'blocked'] as RoadStatus[]).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={cor.status === st}
                            onClick={() =>
                              void updateCorridorStatus(cor.id, st).then(onFeedback)
                            }
                            className={`rounded border px-2 py-1 text-[11px] font-medium capitalize transition ${
                              cor.status === st
                                ? 'cursor-default border-[#38D6C3]/50 bg-[#38D6C3]/15 text-[#38D6C3]'
                                : 'border-[#203849] bg-[#102535] text-[#9DB1BF] hover:text-[#F0F6FA]'
                            }`}
                          >
                            {st}
                          </button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
