import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, PackageCheck, PlusCircle, Truck } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { TerrainMap3D } from '@/components/TerrainMap3D';
import { evaluateCorridorSafety } from '@/domain/routing';
import { formatTime } from '@/lib/utils';
import { type ActionResult, useEmergency } from '@/state/EmergencyContext';
import type { DeliveryStatus } from '@/types/emergency';

interface DeliveryTrackingPageProps {
  onFeedback: (res: ActionResult) => void;
}

const NEXT_ACTION_LABEL: Record<DeliveryStatus, string | null> = {
  pending: 'Dispatch Vehicle',
  dispatched: 'Mark In Transit',
  in_transit: 'Confirm Delivered',
  delivered: null,
};

const DELIVERY_STEPS: DeliveryStatus[] = [
  'pending',
  'dispatched',
  'in_transit',
  'delivered',
];

export function DeliveryTrackingPage({ onFeedback }: DeliveryTrackingPageProps) {
  const {
    deliveries,
    incidents,
    locations,
    suppliers,
    supplyItems,
    vehicles,
    corridors,
    createDispatch,
    advanceDeliveryStatus,
  } = useEmergency();

  const [statusFilter, setStatusFilter] = useState<'all' | DeliveryStatus>('all');
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string | null>(
    deliveries.find((d) => d.status === 'in_transit')?.id ?? deliveries[0]?.id ?? null
  );

  const openIncidents = useMemo(
    () => incidents.filter((i) => i.status !== 'contained'),
    [incidents]
  );

  const [incidentId, setIncidentId] = useState(openIncidents[0]?.id ?? 'INC-201');
  const selectedIncident = useMemo(
    () => incidents.find((i) => i.id === incidentId) ?? openIncidents[0],
    [incidents, openIncidents, incidentId]
  );

  const availableItems = useMemo(
    () => supplyItems.filter((item) => item.availableUnits > 0),
    [supplyItems]
  );
  const [supplyItemId, setSupplyItemId] = useState(availableItems[0]?.id ?? 'ITM-01');
  const selectedItem = useMemo(
    () => supplyItems.find((s) => s.id === supplyItemId) ?? availableItems[0],
    [supplyItems, availableItems, supplyItemId]
  );

  const [quantity, setQuantity] = useState('10');
  const [vehicleId, setVehicleId] = useState(
    vehicles.find((v) => v.status === 'available')?.id ?? vehicles[0]?.id ?? 'VEH-01'
  );

  const candidateRoutes = useMemo(() => {
    if (!selectedIncident || !selectedItem) return [];
    return corridors.filter(
      (c) =>
        c.fromId === selectedItem.supplierId &&
        c.toId === selectedIncident.locationId
    );
  }, [corridors, selectedIncident, selectedItem]);

  const [routeId, setRouteId] = useState('');
  const effectiveRouteId = useMemo(() => {
    if (candidateRoutes.some((r) => r.id === routeId)) {
      return routeId;
    }
    const safeFirst = candidateRoutes.find((r) => r.status !== 'blocked');
    return safeFirst?.id ?? candidateRoutes[0]?.id ?? '';
  }, [candidateRoutes, routeId]);

  const locationMap = useMemo(
    () => new Map(locations.map((l) => [l.id, l])),
    [locations]
  );
  const supplierMap = useMemo(
    () => new Map(suppliers.map((s) => [s.id, s])),
    [suppliers]
  );
  const vehicleMap = useMemo(
    () => new Map(vehicles.map((v) => [v.id, v])),
    [vehicles]
  );
  const corridorMap = useMemo(
    () => new Map(corridors.map((c) => [c.id, c])),
    [corridors]
  );

  const numericQty = Number(quantity);
  const estimatedWeightKg =
    selectedItem && Number.isFinite(numericQty) && numericQty > 0
      ? numericQty * selectedItem.unitWeightKg
      : 0;
  const estimatedVolumeM3 =
    selectedItem && Number.isFinite(numericQty) && numericQty > 0
      ? numericQty * selectedItem.unitVolumeM3
      : 0;

  const filteredDeliveries = useMemo(() => {
    if (statusFilter === 'all') return deliveries;
    return deliveries.filter((d) => d.status === statusFilter);
  }, [deliveries, statusFilter]);

  const activeDelivery = useMemo(
    () => deliveries.find((d) => d.id === selectedDeliveryId) ?? deliveries[0] ?? null,
    [deliveries, selectedDeliveryId]
  );

  const focusCoord = activeDelivery
    ? locationMap.get(activeDelivery.locationId)?.coordinates ?? null
    : null;

  async function handleDispatchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedIncident || !selectedItem) {
      onFeedback({ ok: false, message: 'Select an incident and supply item first.' });
      return;
    }
    const res = await createDispatch({
      incidentId: selectedIncident.id,
      supplyItemId: selectedItem.id,
      quantity: numericQty,
      vehicleId,
      routeId: effectiveRouteId,
    });
    onFeedback(res);
  }

  return (
    <div className="space-y-5">
      {/* Stage Validated Dispatch Console */}
      <section
        aria-label="Create Validated Relief Dispatch"
        className="ops-depth-card rounded-lg border border-[#203849] bg-[#0B1B2A] p-4"
      >
        <div className="flex items-center gap-2 border-b border-[#203849] pb-2.5">
          <PlusCircle className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#F0F6FA]">
            Stage Validated Dispatch (DEMO)
          </h2>
        </div>
        <p className="mt-2 text-xs text-[#9DB1BF]">
          Enforces inventory stock, vehicle payload/volume bounds, and corridor flood safety in an atomic SQLite transaction. Human approval required before dispatch.
        </p>

        <form onSubmit={handleDispatchSubmit} className="mt-3.5 grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          <div>
            <label htmlFor="disp-incident" className="block text-xs font-medium text-[#9DB1BF]">
              Target Incident
            </label>
            <select
              id="disp-incident"
              value={selectedIncident?.id ?? ''}
              onChange={(e) => setIncidentId(e.target.value)}
              className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
            >
              {openIncidents.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  {inc.id} — {inc.title} ({inc.locationId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="disp-supply" className="block text-xs font-medium text-[#9DB1BF]">
              Supply Item & Supplier
            </label>
            <select
              id="disp-supply"
              value={selectedItem?.id ?? ''}
              onChange={(e) => setSupplyItemId(e.target.value)}
              className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
            >
              {supplyItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} — {item.availableUnits} {item.unitLabel} ({item.supplierId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="disp-qty" className="block text-xs font-medium text-[#9DB1BF]">
              Quantity ({selectedItem?.unitLabel ?? 'units'})
            </label>
            <input
              id="disp-qty"
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 font-mono text-xs text-[#F0F6FA]"
            />
            <p className="mt-1 font-mono text-[11px] text-[#9DB1BF]">
              Cargo: {estimatedWeightKg.toFixed(1)} kg • {estimatedVolumeM3.toFixed(2)} m³
            </p>
          </div>

          <div>
            <label htmlFor="disp-vehicle" className="block text-xs font-medium text-[#9DB1BF]">
              Assigned Vehicle
            </label>
            <select
              id="disp-vehicle"
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.callSign} [{v.status}] — {v.maxWeightKg}kg / {v.maxVolumeM3}m³
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="disp-route" className="block text-xs font-medium text-[#9DB1BF]">
              Corridor Route ({selectedItem?.supplierId} → {selectedIncident?.locationId})
            </label>
            <select
              id="disp-route"
              value={effectiveRouteId}
              onChange={(e) => setRouteId(e.target.value)}
              className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
            >
              {candidateRoutes.length === 0 ? (
                <option value="">No direct corridor for this supplier-zone pair</option>
              ) : (
                candidateRoutes.map((r) => {
                  const veh = vehicleMap.get(vehicleId);
                  const evalResult = evaluateCorridorSafety(
                    r,
                    veh?.floodClearanceMeters ?? 0
                  );
                  return (
                    <option key={r.id} value={r.id}>
                      {r.id} — {r.name} [{r.status.toUpperCase()}]
                      {evalResult.isSafe ? ' ✓' : ' (UNSAFE)'}
                    </option>
                  );
                })
              )}
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={candidateRoutes.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded bg-[#38D6C3] px-4 py-2 text-xs font-bold text-[#07111D] transition hover:bg-[#52E0CF] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Validate & Create Dispatch
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </form>
      </section>

      {/* 3D Delivery Journey & Timeline Inspector */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <TerrainMap3D
            mode="deliveries"
            title="3D Delivery Journey Visualization (DEMO SIMULATION)"
            heightClass="h-[340px] sm:h-[400px]"
            locations={locations}
            suppliers={suppliers}
            supplyItems={supplyItems}
            vehicles={vehicles}
            corridors={corridors}
            deliveries={deliveries}
            highlightedDeliveryId={activeDelivery?.id ?? null}
            selectedEntityId={activeDelivery?.routeId ?? null}
            focusCoord={focusCoord}
            overlayBanner={
              activeDelivery ? (
                <div className="rounded border border-[#203849] bg-[#07111D]/90 px-3 py-1.5 font-mono text-[11px] text-[#F0F6FA]">
                  <span className="text-[#38D6C3]">{activeDelivery.id}</span> •{' '}
                  {activeDelivery.status.toUpperCase()} • DEMO SIMULATION
                </div>
              ) : null
            }
          />
        </div>

        <aside
          aria-label="Selected Delivery Journey Timeline"
          className="ops-depth-card rounded-lg border border-[#203849] bg-[#0B1B2A] p-4 xl:col-span-4"
        >
          {activeDelivery ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#203849] pb-2.5">
                <span className="font-mono text-xs font-bold text-[#38D6C3]">
                  {activeDelivery.id} • JOURNEY
                </span>
                <StatusBadge variant={activeDelivery.status} />
              </div>

              <div>
                <p className="text-xs font-semibold text-[#F0F6FA]">
                  {activeDelivery.quantity} units — {activeDelivery.supplyName}
                </p>
                <p className="mt-1 text-xs text-[#9DB1BF]">
                  {supplierMap.get(activeDelivery.supplierId)?.name ?? activeDelivery.supplierId} →{' '}
                  {locationMap.get(activeDelivery.locationId)?.name ?? activeDelivery.locationId}
                </p>
              </div>

              <ol className="space-y-2 border-t border-[#203849] pt-3">
                {DELIVERY_STEPS.map((step, idx) => {
                  const activeIdx = DELIVERY_STEPS.indexOf(activeDelivery.status);
                  const reached = idx <= activeIdx;
                  return (
                    <li
                      key={step}
                      className={`flex items-center gap-2 rounded border px-3 py-1.5 text-xs ${
                        reached
                          ? 'border-[#38D6C3]/45 bg-[#102535] text-[#F0F6FA]'
                          : 'border-[#203849] bg-[#07111D] text-[#9DB1BF]'
                      }`}
                    >
                      {reached ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#53C99A]" aria-hidden="true" />
                      ) : step === 'in_transit' ? (
                        <Truck className="h-3.5 w-3.5 text-[#6F8796]" aria-hidden="true" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 text-[#6F8796]" aria-hidden="true" />
                      )}
                      <span className="font-mono uppercase">{step.replace('_', ' ')}</span>
                    </li>
                  );
                })}
              </ol>

              <p className="font-mono text-[11px] text-[#9DB1BF]">
                Route: {corridorMap.get(activeDelivery.routeId)?.name ?? activeDelivery.routeId} • Vehicle:{' '}
                {vehicleMap.get(activeDelivery.vehicleId)?.callSign ?? activeDelivery.vehicleId}
              </p>
            </div>
          ) : (
            <p className="text-xs text-[#9DB1BF]">Select a delivery below to inspect its 3D route.</p>
          )}
        </aside>
      </div>

      {/* Delivery Operations Log */}
      <section
        aria-label="Active and Completed Deliveries"
        className="rounded-lg border border-[#203849] bg-[#0B1B2A] p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-4 w-4 text-[#53C99A]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#F0F6FA]">
              Delivery Operations Log ({filteredDeliveries.length} DEMO Runs)
            </h2>
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | DeliveryStatus)}
            aria-label="Filter deliveries by status"
            className="rounded border border-[#203849] bg-[#102535] px-3 py-1.5 text-xs text-[#F0F6FA]"
          >
            <option value="all">All Delivery Statuses</option>
            <option value="pending">Pending</option>
            <option value="dispatched">Dispatched</option>
            <option value="in_transit">In Transit</option>
            <option value="delivered">Delivered</option>
          </select>
        </div>

        <div className="divide-y divide-[#203849]">
          {filteredDeliveries.map((del) => {
            const loc = locationMap.get(del.locationId);
            const sup = supplierMap.get(del.supplierId);
            const veh = vehicleMap.get(del.vehicleId);
            const rte = corridorMap.get(del.routeId);
            const nextLabel = NEXT_ACTION_LABEL[del.status];
            const isSelected = activeDelivery?.id === del.id;

            return (
              <article
                key={del.id}
                onClick={() => setSelectedDeliveryId(del.id)}
                className={`cursor-pointer flex flex-col justify-between gap-3 px-2 py-3.5 transition lg:flex-row lg:items-center ${
                  isSelected ? 'bg-[#102535]/80' : 'hover:bg-[#102535]/40'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#38D6C3]">
                      {del.id}
                    </span>
                    <StatusBadge variant={del.status} />
                    <span className="rounded border border-[#203849] bg-[#07111D] px-2 py-0.5 font-mono text-[11px] text-[#9DB1BF]">
                      Priority {del.priorityScore}/100
                    </span>
                  </div>

                  <p className="text-xs font-semibold text-[#F0F6FA]">
                    {del.quantity} units — {del.supplyName}
                  </p>
                  <p className="text-xs text-[#9DB1BF]">
                    {sup?.name ?? del.supplierId} → {loc?.name ?? del.locationId} via{' '}
                    <span className="text-[#38D6C3]">{rte?.name ?? del.routeId}</span>
                  </p>
                  <p className="font-mono text-[11px] text-[#9DB1BF]">
                    Vehicle: {veh?.callSign ?? del.vehicleId} • Load: {del.totalWeightKg} kg ({del.totalVolumeM3} m³) • Updated {formatTime(del.updatedAt)}
                  </p>
                </div>

                {nextLabel && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void advanceDeliveryStatus(del.id).then(onFeedback);
                    }}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded border border-[#38D6C3]/45 bg-[#102535] px-3 py-1.5 text-xs font-semibold text-[#38D6C3] transition hover:bg-[#38D6C3]/15"
                  >
                    {nextLabel}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
