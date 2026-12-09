import { useMemo, useState } from 'react';
import { AlertTriangle, Boxes, Building2, Search } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { TerrainMap3D } from '@/components/TerrainMap3D';
import { formatNumber } from '@/lib/utils';
import { useEmergency } from '@/state/EmergencyContext';
import type { PageId, SupplyCategory } from '@/types/emergency';

const CATEGORIES: Array<'All' | SupplyCategory> = [
  'All',
  'Medical',
  'Water',
  'Food',
  'Shelter',
  'Power & Comms',
];

interface SupplyNetworkPageProps {
  onNavigate: (page: PageId) => void;
}

export function SupplyNetworkPage({ onNavigate }: SupplyNetworkPageProps) {
  const { locations, suppliers, supplyItems, vehicles, corridors, deliveries } =
    useEmergency();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | SupplyCategory>('All');
  const [supplierFilter, setSupplierFilter] = useState<string>('all');

  const supplierMap = useMemo(
    () => new Map(suppliers.map((s) => [s.id, s])),
    [suppliers]
  );

  const selectedSupplierObj =
    supplierFilter !== 'all' ? supplierMap.get(supplierFilter) ?? null : null;

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return supplyItems.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (supplierFilter !== 'all' && item.supplierId !== supplierFilter) return false;
      if (!q) return true;
      const supName = supplierMap.get(item.supplierId)?.name.toLowerCase() ?? '';
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        supName.includes(q)
      );
    });
  }, [supplyItems, query, categoryFilter, supplierFilter, supplierMap]);

  const lowStockCount = useMemo(
    () => supplyItems.filter((i) => i.availableUnits < 50).length,
    [supplyItems]
  );

  return (
    <div className="space-y-5">
      {/* 5 Suppliers Strip */}
      <section
        aria-label="Relief Suppliers Network"
        className="ops-depth-card rounded-lg border border-[#203849] bg-[#0B1B2A] p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Building2 className="h-4 w-4 text-[#4A9EFF]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#F0F6FA]">
              Supplier Hubs ({suppliers.length} DEMO Nodes)
            </h2>
            {lowStockCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded border border-[#E9AE58]/45 bg-[#E9AE58]/10 px-2 py-0.5 font-mono text-[11px] text-[#E9AE58]">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                {lowStockCount} Low-Stock Line(s)
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('deliveries')}
            className="rounded border border-[#38D6C3]/40 bg-[#102535] px-3 py-1.5 text-xs font-semibold text-[#38D6C3] hover:bg-[#38D6C3]/10"
          >
            Open Dispatch & Delivery Console
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
          {suppliers.map((sup) => {
            const supUnits = supplyItems
              .filter((i) => i.supplierId === sup.id)
              .reduce((sum, i) => sum + i.availableUnits, 0);

            return (
              <button
                key={sup.id}
                type="button"
                onClick={() =>
                  setSupplierFilter((prev) => (prev === sup.id ? 'all' : sup.id))
                }
                aria-pressed={supplierFilter === sup.id}
                className={`ops-depth-card rounded-lg border p-3.5 text-left transition ${
                  supplierFilter === sup.id
                    ? 'border-[#38D6C3] bg-[#102535]'
                    : 'border-[#203849] bg-[#07111D] hover:border-[#38D6C3]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#4A9EFF]">
                    {sup.id}
                  </span>
                  <StatusBadge
                    variant={sup.operationalStatus === 'operational' ? 'available' : 'restricted'}
                    customLabel={sup.operationalStatus === 'operational' ? 'ONLINE' : 'LIMITED'}
                  />
                </div>
                <p className="mt-2 text-xs font-semibold text-[#F0F6FA]">{sup.name}</p>
                <p className="mt-0.5 text-[11px] text-[#9DB1BF]">{sup.district}</p>
                <div className="mt-2.5 flex items-center justify-between border-t border-[#203849] pt-2 text-[11px]">
                  <span className="text-[#9DB1BF]">Available:</span>
                  <span className="font-mono font-bold text-[#38D6C3]">
                    {formatNumber(supUnits)} units
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3D Logistics Distribution World */}
      <TerrainMap3D
        mode="supplies"
        title="3D Supply Network & Distribution Relationships"
        heightClass="h-[340px] sm:h-[400px]"
        locations={locations}
        suppliers={suppliers}
        supplyItems={supplyItems}
        vehicles={vehicles}
        corridors={corridors}
        deliveries={deliveries}
        selectedEntityId={selectedSupplierObj?.id ?? null}
        focusCoord={selectedSupplierObj?.coordinates ?? null}
        highlightedSupplierId={selectedSupplierObj?.id ?? suppliers[0]?.id ?? null}
      />

      {/* Inventory Table */}
      <section
        aria-label="Supply Inventory Catalog"
        className="rounded-lg border border-[#203849] bg-[#0B1B2A] p-4"
      >
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <Boxes className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#F0F6FA]">
              Inventory Catalog (5 Categories • DEMO)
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
                placeholder="Search supplies..."
                aria-label="Search supply inventory"
                className="w-full rounded border border-[#203849] bg-[#102535] py-1.5 pl-8 pr-3 text-xs text-[#F0F6FA] placeholder:text-[#6F8796] sm:w-56"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | SupplyCategory)}
              aria-label="Filter by supply category"
              className="rounded border border-[#203849] bg-[#102535] px-3 py-1.5 text-xs text-[#F0F6FA]"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All Categories' : cat}
                </option>
              ))}
            </select>

            {supplierFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setSupplierFilter('all')}
                className="rounded border border-[#203849] bg-[#102535] px-3 py-1.5 text-xs text-[#38D6C3] hover:border-[#38D6C3]/50"
              >
                Clear Filter
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#203849] text-[#9DB1BF]">
                <th className="py-2.5 pr-4">Item</th>
                <th className="py-2.5 pr-4">Category</th>
                <th className="py-2.5 pr-4">Supplier</th>
                <th className="py-2.5 pr-4 text-right">Available</th>
                <th className="py-2.5 pr-4 text-right">Reserved</th>
                <th className="py-2.5 pr-4 text-right">Unit Weight</th>
                <th className="py-2.5 text-right">Unit Volume</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#203849]">
              {filteredItems.map((item) => {
                const supplier = supplierMap.get(item.supplierId);
                const isLow = item.availableUnits < 50;
                return (
                  <tr key={item.id} className="hover:bg-[#102535]/60">
                    <td className="py-2.5 pr-4 font-medium text-[#F0F6FA]">
                      <span className="mr-2 font-mono text-[#38D6C3]">{item.id}</span>
                      {item.name}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="rounded border border-[#203849] bg-[#102535] px-2 py-0.5 text-[11px] text-[#4A9EFF]">
                        {item.category}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-[#9DB1BF]">
                      {supplier?.name ?? item.supplierId}
                    </td>
                    <td
                      className={`py-2.5 pr-4 text-right font-mono font-semibold ${
                        isLow ? 'text-[#E9AE58]' : 'text-[#53C99A]'
                      }`}
                    >
                      {formatNumber(item.availableUnits)} {item.unitLabel}
                      {isLow && ' (LOW)'}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-[#E9AE58]">
                      {formatNumber(item.reservedUnits)}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-[#9DB1BF]">
                      {item.unitWeightKg} kg
                    </td>
                    <td className="py-2.5 text-right font-mono text-[#9DB1BF]">
                      {item.unitVolumeM3} m³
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
