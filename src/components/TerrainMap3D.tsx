import React, { Component, lazy, Suspense, useEffect, useState } from 'react';
import {
  Box,
  Compass,
  Globe,
  Layers,
  Map as MapIcon,
  Mountain,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { TacticalMap } from '@/components/TacticalMap';
import type {
  MapCameraMode,
  MapTelemetryStatus,
  OsmTileTheme,
  TerrainInspectItem,
} from '@/components/three/TerrainMapLibre3D';
import {
  detectWebGLSupport,
  TELANGANA_REGIONS,
} from '@/components/three/sceneUtils';
import type {
  AffectedLocation,
  Coordinates,
  Delivery,
  Incident,
  RoadCorridor,
  Supplier,
  SupplyItem,
  Vehicle,
} from '@/types/emergency';

const LazyTerrainMapLibre3D = lazy(
  () => import('@/components/three/TerrainMapLibre3D')
);

class WebGLErrorBoundary extends Component<
  { onError: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { onError: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

interface TerrainMap3DProps {
  mode?: 'overview' | 'incidents' | 'supplies' | 'routes' | 'deliveries';
  title?: string;
  heightClass?: string;
  locations: AffectedLocation[];
  incidents?: Incident[];
  suppliers: Supplier[];
  supplyItems?: SupplyItem[];
  vehicles: Vehicle[];
  corridors: RoadCorridor[];
  deliveries: Delivery[];
  selectedEntityId?: string | null;
  focusCoord?: Coordinates | null;
  highlightedSupplierId?: string | null;
  highlightedDeliveryId?: string | null;
  enableIntroSweep?: boolean;
  overlayBanner?: React.ReactNode;
  onSelectInspect?: (item: TerrainInspectItem | null) => void;
}

export function TerrainMap3D({
  title = 'Telangana 3D Emergency Operations Map',
  heightClass = 'h-[460px] sm:h-[560px]',
  locations,
  incidents = [],
  suppliers,
  supplyItems = [],
  vehicles,
  corridors,
  deliveries,
  selectedEntityId = null,
  focusCoord = null,
  highlightedSupplierId = null,
  highlightedDeliveryId = null,
  overlayBanner,
  onSelectInspect,
}: TerrainMap3DProps) {
  const [webglSupported, setWebglSupported] = useState<boolean>(
    detectWebGLSupport
  );
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(() =>
    detectWebGLSupport() ? '3d' : '2d'
  );
  const [cameraMode, setCameraMode] = useState<MapCameraMode>('3d_terrain');
  const [osmTheme, setOsmTheme] = useState<OsmTileTheme>('dark_navy');
  const [showLocations, setShowLocations] = useState(true);
  const [showSuppliers, setShowSuppliers] = useState(true);
  const [showVehicles, setShowVehicles] = useState(true);
  const [showCorridors, setShowCorridors] = useState(true);
  const [selectedItem, setSelectedItem] = useState<TerrainInspectItem | null>(
    null
  );
  const [hoverCoords, setHoverCoords] = useState<Coordinates | null>(null);
  const [mapStatus, setMapStatus] = useState<MapTelemetryStatus>({
    basemapSource: 'openstreetmap',
    elevationSource: 'loading',
    zoom: 7.1,
    pitch: 44,
  });

  const [fitTelanganaTick, setFitTelanganaTick] = useState(0);
  const [resetCameraTick, setResetCameraTick] = useState(0);
  const [focusTarget, setFocusTarget] = useState<{
    coords: Coordinates;
    zoom?: number;
    seq: number;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchNotice, setSearchNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!focusCoord) return;
    setFocusTarget((prev) => ({
      coords: focusCoord,
      zoom: 12.4,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, [focusCoord]);

  const handleSelectItem = (item: TerrainInspectItem | null) => {
    setSelectedItem(item);
    onSelectInspect?.(item);
  };

  const handleSelectQuickNode = (loc: AffectedLocation) => {
    const linkedInc = incidents.find((i) => i.locationId === loc.id);
    const nextItem: TerrainInspectItem = linkedInc
      ? {
          kind: 'incident',
          id: linkedInc.id,
          title: linkedInc.title,
          subtitle: `${loc.name} • ${loc.coordinates.lat.toFixed(4)}°N, ${loc.coordinates.lng.toFixed(4)}°E`,
          tone: loc.floodDepthMeters >= 2.0 ? 'red' : 'amber',
          metrics: [
            { label: 'Incident ID', value: linkedInc.id },
            { label: 'Severity', value: linkedInc.severity.toUpperCase() },
            { label: 'Category', value: linkedInc.requiredCategory },
            { label: 'Affected Area', value: loc.name },
            {
              label: 'Requirements',
              value: `${linkedInc.allocatedUnits}/${linkedInc.requiredUnits} units`,
            },
            { label: 'Status', value: linkedInc.status.toUpperCase() },
          ],
        }
      : {
          kind: 'location',
          id: loc.id,
          title: loc.name,
          subtitle: `${loc.zoneCode} • ${loc.coordinates.lat.toFixed(4)}°N, ${loc.coordinates.lng.toFixed(4)}°E`,
          tone: loc.floodDepthMeters >= 2.0 ? 'red' : 'amber',
          metrics: [
            { label: 'Flood Depth', value: `${loc.floodDepthMeters} m` },
            {
              label: 'Affected Pop.',
              value: loc.affectedPopulation.toLocaleString(),
            },
            { label: 'Vulnerability', value: `${loc.vulnerabilityScore}/10` },
          ],
        };

    const isDeselect = selectedItem?.id === nextItem.id;
    handleSelectItem(isDeselect ? null : nextItem);
    if (!isDeselect) {
      setFocusTarget((prev) => ({
        coords: loc.coordinates,
        zoom: 12.2,
        seq: (prev?.seq ?? 0) + 1,
      }));
    }
  };

  const handleJumpRegion = (regionId: string) => {
    const reg = TELANGANA_REGIONS.find((r) => r.id === regionId);
    if (!reg) return;
    if (reg.id === 'telangana-state') {
      setFitTelanganaTick((t) => t + 1);
    } else {
      setFocusTarget((prev) => ({
        coords: reg.coords,
        zoom: reg.zoom,
        seq: (prev?.seq ?? 0) + 1,
      }));
    }
    setSearchNotice(`Focused: ${reg.label}`);
  };

  const handleGeoSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;

    const localRegion = TELANGANA_REGIONS.find((r) =>
      r.label.toLowerCase().includes(q)
    );
    if (localRegion) {
      handleJumpRegion(localRegion.id);
      return;
    }

    const locMatch = locations.find(
      (l) => l.name.toLowerCase().includes(q) || l.id.toLowerCase() === q
    );
    if (locMatch) {
      handleSelectQuickNode(locMatch);
      setSearchNotice(`Focused: ${locMatch.name}`);
      return;
    }

    const supMatch = suppliers.find(
      (s) => s.name.toLowerCase().includes(q) || s.id.toLowerCase() === q
    );
    if (supMatch) {
      setFocusTarget((prev) => ({
        coords: supMatch.coordinates,
        zoom: 12.5,
        seq: (prev?.seq ?? 0) + 1,
      }));
      setSearchNotice(`Focused: ${supMatch.name}`);
      return;
    }

    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 4000);
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(`${searchQuery.trim()} Telangana India`)}&lat=17.85&lon=79.1&limit=1`;
      const res = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as {
          features?: Array<{
            geometry?: { coordinates?: [number, number] };
            properties?: { name?: string };
          }>;
        };
        const feat = json.features?.[0];
        const coords = feat?.geometry?.coordinates;
        if (coords && coords.length >= 2) {
          setFocusTarget((prev) => ({
            coords: { lat: coords[1], lng: coords[0] },
            zoom: 12.0,
            seq: (prev?.seq ?? 0) + 1,
          }));
          setSearchNotice(
            `OSM Match: ${feat?.properties?.name ?? searchQuery.trim()}`
          );
          return;
        }
      }
      setSearchNotice('No Telangana match found. Try Bhongir, Warangal, Nalgonda, or Hyderabad.');
    } catch {
      setSearchNotice('Geocoding unavailable offline; use regional presets.');
    }
  };

  return (
    <section
      aria-label="3D Geospatial Emergency Terrain Display"
      className="ops-depth-card overflow-hidden rounded-lg border border-[#203849] bg-[#0C1C2B]"
    >
      {/* Primary Geospatial Header & Projection Bar */}
      <div className="flex flex-col gap-3 border-b border-[#203849] bg-[#102535] px-4 py-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <Compass className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#F0F6FA]">{title}</h2>
            <StatusBadge variant="demo" customLabel="TELANGANA OSM · DEMO" />
            {!webglSupported && (
              <span className="rounded border border-[#E9AE58]/40 bg-[#E9AE58]/10 px-2 py-0.5 font-mono text-[11px] text-[#E9AE58]">
                2D Fallback Active
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {viewMode === '3d' && webglSupported && (
              <button
                type="button"
                onClick={() =>
                  setOsmTheme((t) =>
                    t === 'dark_navy' ? 'standard_osm' : 'dark_navy'
                  )
                }
                className="rounded border border-[#203849] bg-[#0C1C2B] px-2.5 py-1 text-xs font-medium text-[#9DB1BF] transition hover:border-[#38D6C3]/50 hover:text-[#F0F6FA]"
              >
                {osmTheme === 'dark_navy' ? 'Standard OSM' : 'Dark Ops OSM'}
              </button>
            )}

            <div
              className="inline-flex rounded border border-[#203849] bg-[#081522] p-0.5"
              role="group"
              aria-label="Map projection mode"
            >
              <button
                type="button"
                disabled={!webglSupported}
                onClick={() => {
                  setViewMode('3d');
                  setCameraMode('3d_terrain');
                }}
                aria-pressed={viewMode === '3d' && cameraMode === '3d_terrain'}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition ${
                  viewMode === '3d' && cameraMode === '3d_terrain'
                    ? 'bg-[#38D6C3]/20 text-[#38D6C3]'
                    : 'text-[#9DB1BF] hover:text-[#F0F6FA]'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <Box className="h-3.5 w-3.5" aria-hidden="true" />
                3D Terrain
              </button>
              <button
                type="button"
                disabled={!webglSupported}
                onClick={() => {
                  setViewMode('3d');
                  setCameraMode('top_down');
                }}
                aria-pressed={viewMode === '3d' && cameraMode === 'top_down'}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition ${
                  viewMode === '3d' && cameraMode === 'top_down'
                    ? 'bg-[#38D6C3]/20 text-[#38D6C3]'
                    : 'text-[#9DB1BF] hover:text-[#F0F6FA]'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                Top-Down
              </button>
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                aria-pressed={viewMode === '2d'}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition ${
                  viewMode === '2d'
                    ? 'bg-[#38D6C3]/20 text-[#38D6C3]'
                    : 'text-[#9DB1BF] hover:text-[#F0F6FA]'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                2D Tactical
              </button>
            </div>

            {viewMode === '3d' && webglSupported && (
              <>
                <button
                  type="button"
                  onClick={() => setFitTelanganaTick((t) => t + 1)}
                  className="inline-flex items-center gap-1 rounded border border-[#203849] bg-[#0C1C2B] px-2.5 py-1 text-xs font-medium text-[#38D6C3] transition hover:border-[#38D6C3]"
                >
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  Fit Telangana
                </button>
                <button
                  type="button"
                  onClick={() => setResetCameraTick((t) => t + 1)}
                  className="inline-flex items-center gap-1 rounded border border-[#203849] bg-[#0C1C2B] px-2.5 py-1 text-xs font-medium text-[#9DB1BF] transition hover:border-[#38D6C3]/50 hover:text-[#F0F6FA]"
                  aria-label="Reset 3D camera view"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset View
                </button>
              </>
            )}
          </div>
        </div>

        {/* Regional Navigation, Geographic Search & Layer Toggles */}
        <div className="flex flex-col gap-2 border-t border-[#203849]/70 pt-2.5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <form onSubmit={(e) => void handleGeoSearch(e)} className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9DB1BF]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Bhongir, Warangal, Hyderabad..."
                aria-label="Search Telangana locations"
                className="w-56 rounded border border-[#203849] bg-[#081522] py-1 pl-8 pr-2.5 text-xs text-[#F0F6FA] placeholder:text-[#6F8796]"
              />
            </form>

            <div className="flex flex-wrap items-center gap-1">
              {TELANGANA_REGIONS.slice(0, 5).map((reg) => (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => handleJumpRegion(reg.id)}
                  className="rounded border border-[#203849] bg-[#081522] px-2 py-1 text-[11px] font-medium text-[#9DB1BF] transition hover:border-[#38D6C3]/50 hover:text-[#F0F6FA]"
                >
                  {reg.label}
                </button>
              ))}
            </div>
            {searchNotice && (
              <span className="font-mono text-[10px] text-[#38D6C3]">
                {searchNotice}
              </span>
            )}
          </div>

          {viewMode === '3d' && webglSupported && (
            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label="3D map layers"
            >
              <span className="mr-1 inline-flex items-center gap-1 text-xs text-[#9DB1BF]">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <button
                type="button"
                aria-pressed={showLocations}
                onClick={() => setShowLocations((v) => !v)}
                className={`rounded border px-2 py-1 text-xs font-medium transition ${
                  showLocations
                    ? 'border-[#EF6464]/50 bg-[#EF6464]/15 text-[#F0F6FA]'
                    : 'border-[#203849] bg-[#0C1C2B] text-[#9DB1BF]'
                }`}
              >
                Zones ({locations.length})
              </button>
              <button
                type="button"
                aria-pressed={showSuppliers}
                onClick={() => setShowSuppliers((v) => !v)}
                className={`rounded border px-2 py-1 text-xs font-medium transition ${
                  showSuppliers
                    ? 'border-[#4A9EFF]/50 bg-[#4A9EFF]/15 text-[#F0F6FA]'
                    : 'border-[#203849] bg-[#0C1C2B] text-[#9DB1BF]'
                }`}
              >
                Suppliers ({suppliers.length})
              </button>
              <button
                type="button"
                aria-pressed={showVehicles}
                onClick={() => setShowVehicles((v) => !v)}
                className={`rounded border px-2 py-1 text-xs font-medium transition ${
                  showVehicles
                    ? 'border-[#53C99A]/50 bg-[#53C99A]/15 text-[#F0F6FA]'
                    : 'border-[#203849] bg-[#0C1C2B] text-[#9DB1BF]'
                }`}
              >
                Fleet ({vehicles.length})
              </button>
              <button
                type="button"
                aria-pressed={showCorridors}
                onClick={() => setShowCorridors((v) => !v)}
                className={`rounded border px-2 py-1 text-xs font-medium transition ${
                  showCorridors
                    ? 'border-[#38D6C3]/50 bg-[#38D6C3]/15 text-[#F0F6FA]'
                    : 'border-[#203849] bg-[#0C1C2B] text-[#9DB1BF]'
                }`}
              >
                Routes ({corridors.length})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Map Viewport */}
      {viewMode === '3d' && webglSupported ? (
        <div className={`relative w-full bg-[#081522] ${heightClass}`}>
          <WebGLErrorBoundary
            onError={() => {
              setWebglSupported(false);
              setViewMode('2d');
            }}
          >
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center font-mono text-xs text-[#9DB1BF]">
                  Initializing Telangana 3D OpenStreetMap terrain renderer...
                </div>
              }
            >
              <LazyTerrainMapLibre3D
                cameraMode={cameraMode}
                osmTheme={osmTheme}
                locations={locations}
                incidents={incidents}
                suppliers={suppliers}
                supplyItems={supplyItems}
                vehicles={vehicles}
                corridors={corridors}
                deliveries={deliveries}
                showLocations={showLocations}
                showSuppliers={showSuppliers}
                showVehicles={showVehicles}
                showCorridors={showCorridors}
                selectedId={selectedItem?.id ?? selectedEntityId}
                highlightedSupplierId={highlightedSupplierId}
                highlightedDeliveryId={highlightedDeliveryId}
                focusTarget={focusTarget}
                fitTelanganaTick={fitTelanganaTick}
                resetCameraTick={resetCameraTick}
                onSelect={handleSelectItem}
                onHoverCoords={setHoverCoords}
                onStatusChange={setMapStatus}
                onWebGLUnavailable={() => {
                  setWebglSupported(false);
                  setViewMode('2d');
                }}
              />
            </Suspense>
          </WebGLErrorBoundary>

          {overlayBanner && (
            <div className="pointer-events-none absolute left-3 top-3 z-10">
              {overlayBanner}
            </div>
          )}

          {/* Geographic Coordinate & Elevation Telemetry Strip */}
          <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-3 rounded border border-[#203849] bg-[#081522]/90 px-3 py-1.5 font-mono text-[10px] text-[#F0F6FA]">
            <span className="text-[#38D6C3]">
              TELANGANA EXTENT · Z{mapStatus.zoom} · PITCH {mapStatus.pitch}°
            </span>
            <span>
              {hoverCoords
                ? `${hoverCoords.lat.toFixed(4)}°N, ${hoverCoords.lng.toFixed(4)}°E`
                : '17.8500°N, 79.1000°E (Bhongir/Hyd Basin)'}
            </span>
            <span className="inline-flex items-center gap-1 text-[#9DB1BF]">
              <Mountain className="h-3 w-3 text-[#38D6C3]" aria-hidden="true" />
              {mapStatus.basemapSource === 'openstreetmap'
                ? 'OSM Dynamic Tiles'
                : 'OSM Offline Grid'}
              {' · '}
              {mapStatus.elevationSource === 'terrarium_dem'
                ? 'Terrarium DEM 3D'
                : mapStatus.elevationSource === 'loading'
                  ? 'DEM Loading...'
                  : 'Flat 3D (DEM Unavailable)'}
            </span>
          </div>

          {/* Floating Object Inspector when Map Object Selected */}
          {selectedItem && (
            <div
              role="region"
              aria-label="Selected Terrain Feature Details"
              className="absolute left-3 top-24 z-10 max-h-[70%] w-72 overflow-y-auto rounded-lg border border-[#203849] bg-[#0C1C2B]/95 p-3.5 shadow-xl sm:left-auto sm:right-14 sm:top-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] font-semibold uppercase text-[#38D6C3]">
                    {selectedItem.kind} • {selectedItem.id}
                  </span>
                  <h3 className="text-sm font-semibold text-[#F0F6FA]">
                    {selectedItem.title}
                  </h3>
                  <p className="font-mono text-[11px] text-[#9DB1BF]">
                    {selectedItem.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectItem(null)}
                  className="rounded p-1 text-[#9DB1BF] hover:bg-[#102535] hover:text-[#F0F6FA]"
                  aria-label="Close terrain inspector"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <dl className="mt-2.5 space-y-1 border-t border-[#203849] pt-2 text-xs">
                {selectedItem.metrics.map((m) => (
                  <div key={m.label} className="flex justify-between gap-2">
                    <dt className="text-[#9DB1BF]">{m.label}:</dt>
                    <dd className="text-right font-mono text-[#F0F6FA]">
                      {m.value}
                    </dd>
                  </div>
                ))}
              </dl>
              {selectedItem.detailList && selectedItem.detailList.length > 0 && (
                <div className="mt-2.5 border-t border-[#203849] pt-2">
                  <p className="mb-1 font-mono text-[10px] uppercase text-[#9DB1BF]">
                    Operational Breakdown
                  </p>
                  <ul className="space-y-1 text-[11px]">
                    {selectedItem.detailList.map((d) => (
                      <li
                        key={d.label}
                        className="flex justify-between gap-2 rounded bg-[#081522] px-2 py-1"
                      >
                        <span className="text-[#9DB1BF]">{d.label}</span>
                        <span className="text-right font-mono text-[#F0F6FA]">
                          {d.value}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="p-3">
          <TacticalMap
            locations={locations}
            incidents={incidents}
            suppliers={suppliers}
            supplyItems={supplyItems}
            vehicles={vehicles}
            corridors={corridors}
            focusCoord={focusTarget?.coords ?? focusCoord}
            heightClass="h-[400px] sm:h-[460px]"
            onSelectInspect={handleSelectItem}
          />
        </div>
      )}

      {/* Footer Legend & Accessible Quick-Inspect Nodes */}
      <div className="flex flex-col gap-2.5 border-t border-[#203849] bg-[#0C1C2B] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-4 text-[#9DB1BF]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#EF6464]" aria-hidden="true" />
              Critical Zone / Blocked Road
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#E9AE58]" aria-hidden="true" />
              Warning / Restricted
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#4A9EFF]" aria-hidden="true" />
              Supplier Hub
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#38D6C3]" aria-hidden="true" />
              Safe Route / Active Fleet
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#53C99A]" aria-hidden="true" />
              Available / Passable
            </span>
          </div>
          <span className="font-mono text-[11px] text-[#9DB1BF]">
            OpenStreetMap Telangana Geography • Synthetic DEMO Overlays • No live GPS
          </span>
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5 border-t border-[#203849]/70 pt-2"
          role="group"
          aria-label="Inspect affected zones"
        >
          <span className="mr-1 font-mono text-[11px] text-[#9DB1BF]">
            Quick Inspect:
          </span>
          {locations.map((loc) => (
            <button
              key={loc.id}
              type="button"
              aria-pressed={selectedItem?.id === loc.id || selectedItem?.subtitle.includes(loc.name)}
              onClick={() => handleSelectQuickNode(loc)}
              className={`rounded border px-2 py-0.5 font-mono text-[11px] transition ${
                selectedItem?.id === loc.id ||
                selectedItem?.subtitle.includes(loc.name)
                  ? 'border-[#38D6C3] bg-[#38D6C3]/15 text-[#F0F6FA]'
                  : 'border-[#203849] bg-[#102535] text-[#9DB1BF] hover:text-[#F0F6FA]'
              }`}
            >
              {loc.id} ({loc.floodDepthMeters}m)
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
