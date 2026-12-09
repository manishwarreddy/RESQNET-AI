import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Layers, Search, ShieldCheck, Truck, Wrench } from 'lucide-react';
import { SceneViewport } from '@/components/three/SceneViewport';
import { StatusBadge } from '@/components/StatusBadge';
import { formatNumber } from '@/lib/utils';
import { type ActionResult, useEmergency } from '@/state/EmergencyContext';
import type { VehicleStatus } from '@/types/emergency';

const FleetCanvasWebGL = lazy(
  () => import('@/components/three/FleetCanvasWebGL')
);

interface FleetManagementPageProps {
  onFeedback: (res: ActionResult) => void;
}

export function FleetManagementPage({ onFeedback }: FleetManagementPageProps) {
  const { vehicles, suppliers, toggleVehicleMaintenance } = useEmergency();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | VehicleStatus>('all');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(
    vehicles[0]?.id ?? null
  );

  const supplierMap = useMemo(
    () => new Map(suppliers.map((s) => [s.id, s])),
    [suppliers]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.callSign.toLowerCase().includes(q) ||
        v.type.toLowerCase().includes(q) ||
        v.id.toLowerCase().includes(q)
      );
    });
  }, [vehicles, query, statusFilter]);

  useEffect(() => {
    if (!selectedVehicleId && vehicles[0]) {
      setSelectedVehicleId(vehicles[0].id);
    }
  }, [vehicles, selectedVehicleId]);

  const activeVehicle = useMemo(
    () =>
      vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0] ?? null,
    [vehicles, selectedVehicleId]
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <SceneViewport
            title="3D Emergency Fleet Staging Bay"
            subtitle="Interactive 3D fleet capacity, status, and flood-clearance display. Click any unit pad to inspect."
            badgeLabel="3D FLEET BAY"
            heightClass="h-[340px] sm:h-[380px]"
            render3D={({ cameraResetTick, onWebGLUnavailable }) => (
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center bg-[#07111D] text-xs text-[#9DB1BF]">
                    Loading 3D fleet staging bay...
                  </div>
                }
              >
                <FleetCanvasWebGL
                  vehicles={vehicles}
                  selectedVehicleId={activeVehicle?.id ?? null}
                  cameraResetTick={cameraResetTick}
                  onSelectVehicle={setSelectedVehicleId}
                  onWebGLUnavailable={onWebGLUnavailable}
                />
              </Suspense>
            )}
            fallback2D={
              <div className="flex h-full flex-col justify-between bg-[#07111D] p-4">
                <div className="flex items-center justify-between text-xs text-[#9DB1BF]">
                  <span className="flex items-center gap-1.5 font-medium text-[#F0F6FA]">
                    <Layers className="h-3.5 w-3.5 text-[#38D6C3]" aria-hidden="true" />
                    Accessible 2D Fleet Staging View ({vehicles.length} DEMO Units)
                  </span>
                  <span className="font-mono text-[10px]">NO LIVE GPS CLAIMED</span>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
                  {vehicles.map((v) => {
                    const loadPct = Math.min(
                      100,
                      Math.round((v.currentLoadKg / v.maxWeightKg) * 100)
                    );
                    const selected = activeVehicle?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVehicleId(v.id)}
                        className={`rounded border p-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#38D6C3] ${
                          selected
                            ? 'border-[#38D6C3] bg-[#102535]'
                            : 'border-[#203849] bg-[#0B1B2A] hover:border-[#38D6C3]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#38D6C3]">
                            {v.id}
                          </span>
                          <StatusBadge variant={v.status} />
                        </div>
                        <p className="mt-1 truncate text-xs font-semibold text-[#F0F6FA]">
                          {v.callSign}
                        </p>
                        <p className="mt-1 font-mono text-[10px] text-[#9DB1BF]">
                          {formatNumber(v.currentLoadKg)}/{formatNumber(v.maxWeightKg)} kg ({loadPct}%) • {v.floodClearanceMeters}m
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            }
          />
        </div>

        <aside
          aria-label="Selected Vehicle Telemetry Panel"
          className="ops-depth-card rounded-lg border border-[#203849] bg-[#0B1B2A] p-4 xl:col-span-4"
        >
          {activeVehicle ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#203849] pb-2.5">
                <div>
                  <p className="font-mono text-[11px] text-[#38D6C3]">
                    {activeVehicle.id} · DEMO UNIT
                  </p>
                  <h3 className="text-sm font-semibold text-[#F0F6FA]">
                    {activeVehicle.callSign}
                  </h3>
                </div>
                <StatusBadge variant={activeVehicle.status} />
              </div>

              <p className="text-xs text-[#9DB1BF]">{activeVehicle.type}</p>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded border border-[#203849] bg-[#102535] p-2.5">
                  <p className="text-[10px] text-[#9DB1BF]">Payload Load</p>
                  <p className="mt-0.5 font-mono font-bold text-[#F0F6FA]">
                    {formatNumber(activeVehicle.currentLoadKg)} /{' '}
                    {formatNumber(activeVehicle.maxWeightKg)} kg
                  </p>
                </div>
                <div className="rounded border border-[#203849] bg-[#102535] p-2.5">
                  <p className="text-[10px] text-[#9DB1BF]">Volume / Clearance</p>
                  <p className="mt-0.5 font-mono font-bold text-[#38D6C3]">
                    {activeVehicle.maxVolumeM3} m³ · {activeVehicle.floodClearanceMeters}m
                  </p>
                </div>
              </div>

              <div className="rounded border border-[#203849] bg-[#102535] p-2.5 text-xs">
                <p className="text-[10px] text-[#9DB1BF]">Home Depot & Assignment</p>
                <p className="mt-1 font-medium text-[#F0F6FA]">
                  {supplierMap.get(activeVehicle.baseSupplierId)?.name ??
                    activeVehicle.baseSupplierId}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[#4A9EFF]">
                  {activeVehicle.assignedDeliveryId
                    ? `Assigned Run: ${activeVehicle.assignedDeliveryId}`
                    : 'Standing by at supplier depot'}
                </p>
              </div>

              <div className="flex items-start gap-2 rounded border border-[#203849] bg-[#07111D] p-2.5 text-[11px] text-[#9DB1BF]">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#53C99A]" aria-hidden="true" />
                <span>
                  Vehicles marked <strong className="text-[#E9AE58]">maintenance</strong> or exceeding flood depth clearance are rejected by dispatch validation.
                </span>
              </div>

              <button
                type="button"
                disabled={
                  activeVehicle.status === 'assigned' ||
                  activeVehicle.status === 'en_route'
                }
                onClick={() =>
                  void toggleVehicleMaintenance(activeVehicle.id).then(onFeedback)
                }
                className="inline-flex w-full items-center justify-center gap-1.5 rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs font-medium text-[#F0F6FA] transition hover:border-[#38D6C3]/60 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Wrench className="h-3.5 w-3.5 text-[#9DB1BF]" aria-hidden="true" />
                {activeVehicle.status === 'maintenance'
                  ? 'Return Selected Unit to Service'
                  : 'Set Selected Unit to Maintenance'}
              </button>
            </div>
          ) : null}
        </aside>
      </div>

      <section
        aria-label="Fleet Search and Filter"
        className="flex flex-col gap-3 rounded-lg border border-[#203849] bg-[#0B1B2A] p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-center gap-2">
          <Truck className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#F0F6FA]">
            Emergency Response Fleet ({vehicles.length} DEMO Units)
          </h2>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9DB1BF]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search call sign or vehicle type..."
              aria-label="Search fleet vehicles"
              className="w-full rounded border border-[#203849] bg-[#102535] py-1.5 pl-8 pr-3 text-xs text-[#F0F6FA] placeholder:text-[#6F8796] sm:w-64"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | VehicleStatus)}
            aria-label="Filter fleet by status"
            className="rounded border border-[#203849] bg-[#102535] px-3 py-1.5 text-xs text-[#F0F6FA]"
          >
            <option value="all">All Statuses</option>
            <option value="available">Available</option>
            <option value="assigned">Assigned</option>
            <option value="en_route">En Route</option>
            <option value="maintenance">Maintenance</option>
          </select>
        </div>
      </section>

      <section
        aria-label="Fleet Vehicle Roster"
        className="overflow-hidden rounded-lg border border-[#203849] bg-[#0B1B2A]"
      >
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#203849] bg-[#102535] text-[#9DB1BF]">
                <th className="px-4 py-3">Unit & Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Capacity & Clearance</th>
                <th className="px-4 py-3">Payload Utilization</th>
                <th className="px-4 py-3">Assignment / Depot</th>
                <th className="px-4 py-3 text-right">Readiness Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#203849]">
              {filtered.map((vehicle) => {
                const loadPct = Math.min(
                  100,
                  Math.round((vehicle.currentLoadKg / vehicle.maxWeightKg) * 100)
                );
                const baseSupplier = supplierMap.get(vehicle.baseSupplierId);
                const isSelected = activeVehicle?.id === vehicle.id;

                return (
                  <tr
                    key={vehicle.id}
                    onClick={() => setSelectedVehicleId(vehicle.id)}
                    className={`cursor-pointer transition-colors hover:bg-[#102535]/60 ${
                      isSelected ? 'bg-[#102535]/80' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <span className="font-mono text-[11px] font-semibold text-[#38D6C3]">
                        {vehicle.id}
                      </span>
                      <p className="font-semibold text-[#F0F6FA]">{vehicle.callSign}</p>
                      <p className="text-[11px] text-[#9DB1BF]">{vehicle.type}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge variant={vehicle.status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-[#F0F6FA]">
                      <p>
                        {formatNumber(vehicle.maxWeightKg)} kg • {vehicle.maxVolumeM3} m³
                      </p>
                      <p className="text-[11px] text-[#38D6C3]">
                        Clearance: {vehicle.floodClearanceMeters} m
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-between font-mono text-[11px] text-[#9DB1BF]">
                        <span>
                          {formatNumber(vehicle.currentLoadKg)} /{' '}
                          {formatNumber(vehicle.maxWeightKg)} kg
                        </span>
                        <span>{loadPct}%</span>
                      </div>
                      <div
                        role="progressbar"
                        aria-valuenow={loadPct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`Payload utilization for ${vehicle.callSign}`}
                        className="mt-1.5 h-1.5 w-36 overflow-hidden rounded bg-[#081522]"
                      >
                        <div
                          className="h-full bg-[#38D6C3] transition-all"
                          style={{ width: `${loadPct}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-[#F0F6FA]">
                        {vehicle.assignedDeliveryId
                          ? `Run: ${vehicle.assignedDeliveryId}`
                          : 'Unassigned'}
                      </p>
                      <p className="text-[11px] text-[#9DB1BF]">
                        Depot: {baseSupplier?.id ?? vehicle.baseSupplierId}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={
                          vehicle.status === 'assigned' || vehicle.status === 'en_route'
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleVehicleMaintenance(vehicle.id).then(onFeedback);
                        }}
                        className="inline-flex items-center gap-1.5 rounded border border-[#203849] bg-[#102535] px-2.5 py-1.5 text-xs font-medium text-[#F0F6FA] transition hover:border-[#38D6C3]/50 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Wrench className="h-3.5 w-3.5 text-[#9DB1BF]" aria-hidden="true" />
                        {vehicle.status === 'maintenance'
                          ? 'Return to Service'
                          : 'Set Maintenance'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
