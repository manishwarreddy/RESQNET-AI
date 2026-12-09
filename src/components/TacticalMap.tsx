import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, MapPin } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import type { TerrainInspectItem } from '@/components/three/TerrainMapLibre3D';
import type {
  AffectedLocation,
  Coordinates,
  Incident,
  RoadCorridor,
  Supplier,
  SupplyItem,
  Vehicle,
} from '@/types/emergency';

interface TacticalMapProps {
  locations: AffectedLocation[];
  incidents?: Incident[];
  suppliers: Supplier[];
  supplyItems?: SupplyItem[];
  vehicles: Vehicle[];
  corridors: RoadCorridor[];
  focusCoord?: Coordinates | null;
  heightClass?: string;
  onSelectInspect?: (item: TerrainInspectItem | null) => void;
}

const TELANGANA_STATE_BOUNDS: L.LatLngBoundsExpression = [
  [15.82, 77.22],
  [19.92, 81.32],
];

export function TacticalMap({
  locations,
  incidents = [],
  suppliers,
  supplyItems = [],
  vehicles,
  corridors,
  focusCoord = null,
  heightClass = 'h-96 sm:h-[460px]',
  onSelectInspect,
}: TacticalMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectInspect);
  onSelectRef.current = onSelectInspect;

  const [showLocations, setShowLocations] = useState(true);
  const [showSuppliers, setShowSuppliers] = useState(true);
  const [showVehicles, setShowVehicles] = useState(true);
  const [showCorridors, setShowCorridors] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [basemapFallback, setBasemapFallback] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) {
      return;
    }

    const isJsdom =
      typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
    if (isJsdom) {
      return;
    }

    try {
      const map = L.map(el, {
        center: [17.85, 79.1],
        zoom: 7,
        minZoom: 6,
        maxZoom: 18,
        zoomControl: true,
        attributionControl: true,
      });

      const osmLayer = L.tileLayer(
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          attribution:
            '&copy; OpenStreetMap contributors • Telangana State Extent (DEMO Overlays)',
          maxZoom: 18,
          crossOrigin: true,
        }
      );

      let tileErrorCount = 0;
      osmLayer.on('tileerror', () => {
        tileErrorCount += 1;
        if (tileErrorCount >= 4) {
          setBasemapFallback(true);
          if (map.hasLayer(osmLayer)) {
            map.removeLayer(osmLayer);
          }
          const TacticalGridLayer = L.GridLayer.extend({
            createTile(coords: L.Coords) {
              const tile = document.createElement('canvas');
              const size = this.getTileSize();
              tile.width = size.x;
              tile.height = size.y;
              const ctx = tile.getContext('2d');
              if (ctx) {
                ctx.fillStyle = '#081522';
                ctx.fillRect(0, 0, size.x, size.y);
                ctx.strokeStyle = 'rgba(56, 214, 195, 0.1)';
                ctx.lineWidth = 1;
                ctx.strokeRect(0, 0, size.x, size.y);
                ctx.fillStyle = 'rgba(157, 177, 191, 0.45)';
                ctx.font = '10px monospace';
                ctx.fillText(`TS-GRID ${coords.x}:${coords.y}`, 8, 16);
              }
              return tile;
            },
          });
          new (TacticalGridLayer as unknown as new () => L.GridLayer)().addTo(
            map
          );
        }
      });

      osmLayer.addTo(map);
      map.fitBounds(TELANGANA_STATE_BOUNDS, { padding: [18, 18] });

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;
      setMapReady(true);
    } catch {
      setMapReady(false);
    }

    return () => {
      if (mapRef.current) {
        try {
          mapRef.current.remove();
        } catch {
          // Ignore cleanup errors on unmounted DOM nodes
        }
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !focusCoord) return;
    mapRef.current.flyTo([focusCoord.lat, focusCoord.lng], 12);
  }, [focusCoord]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group || !mapReady) {
      return;
    }

    try {
      group.clearLayers();

      // Regional context reference marker for Bhongir / Yadadri
      L.circleMarker([17.5108, 78.8889], {
        radius: 5,
        color: '#38D6C3',
        weight: 2,
        fillColor: '#0C1C2B',
        fillOpacity: 1,
      })
        .bindPopup(
          '<strong>Bhongir / Yadadri (Telangana Context)</strong><br/>17.5108°N, 78.8889°E'
        )
        .addTo(group);

      if (showCorridors) {
        for (const corridor of corridors) {
          const latLngs = corridor.path.map(
            (pt) => [pt.lat, pt.lng] as [number, number]
          );
          const color =
            corridor.status === 'blocked'
              ? '#EF6464'
              : corridor.status === 'restricted'
                ? '#E9AE58'
                : '#53C99A';

          const polyline = L.polyline(latLngs, {
            color,
            weight: corridor.status === 'blocked' ? 3.5 : 4,
            opacity: 0.9,
            dashArray: corridor.status === 'passable' ? undefined : '8, 6',
          });
          polyline.bindPopup(
            `<strong>${corridor.name}</strong><br/>Status: ${corridor.status.toUpperCase()}<br/>Distance: ${corridor.distanceKm} km (~${corridor.estimatedMinutes} min)<br/>${corridor.hazardNote}`
          );
          polyline.on('click', () => {
            onSelectRef.current?.({
              kind: 'corridor',
              id: corridor.id,
              title: corridor.name,
              subtitle: `${corridor.fromId} → ${corridor.toId}`,
              tone:
                corridor.status === 'blocked'
                  ? 'red'
                  : corridor.status === 'restricted'
                    ? 'amber'
                    : 'green',
              metrics: [
                { label: 'Route Status', value: corridor.status.toUpperCase() },
                { label: 'Distance', value: `${corridor.distanceKm} km` },
                {
                  label: 'Min Clearance',
                  value: `${corridor.minClearanceMeters} m`,
                },
              ],
              detailList: [{ label: 'Hazard', value: corridor.hazardNote }],
            });
          });
          polyline.addTo(group);
        }
      }

      if (showLocations) {
        for (const loc of locations) {
          const isCritical = loc.floodDepthMeters >= 2.0;
          const zoneColor = isCritical ? '#EF6464' : '#E9AE58';
          const linkedInc = incidents.find((i) => i.locationId === loc.id);

          L.circle([loc.coordinates.lat, loc.coordinates.lng], {
            radius: 1300,
            color: zoneColor,
            fillColor: zoneColor,
            fillOpacity: 0.18,
            weight: 1.5,
          }).addTo(group);

          const marker = L.circleMarker(
            [loc.coordinates.lat, loc.coordinates.lng],
            {
              radius: 9,
              color: '#F0F6FA',
              weight: 2,
              fillColor: zoneColor,
              fillOpacity: 0.95,
            }
          );
          marker.bindPopup(
            `<strong>${linkedInc ? linkedInc.title : loc.name}</strong><br/>Flood Depth: ${loc.floodDepthMeters}m<br/>Affected: ${loc.affectedPopulation.toLocaleString()} residents`
          );
          marker.on('click', () => {
            onSelectRef.current?.(
              linkedInc
                ? {
                    kind: 'incident',
                    id: linkedInc.id,
                    title: linkedInc.title,
                    subtitle: `${loc.name} • ${loc.coordinates.lat.toFixed(4)}°N, ${loc.coordinates.lng.toFixed(4)}°E`,
                    tone: isCritical ? 'red' : 'amber',
                    metrics: [
                      { label: 'Incident ID', value: linkedInc.id },
                      {
                        label: 'Severity',
                        value: linkedInc.severity.toUpperCase(),
                      },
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
                    tone: isCritical ? 'red' : 'amber',
                    metrics: [
                      { label: 'Flood Depth', value: `${loc.floodDepthMeters} m` },
                      {
                        label: 'Affected Pop.',
                        value: loc.affectedPopulation.toLocaleString(),
                      },
                    ],
                  }
            );
          });
          marker.addTo(group);
        }
      }

      if (showSuppliers) {
        for (const sup of suppliers) {
          const items = supplyItems.filter((i) => i.supplierId === sup.id);
          const marker = L.circleMarker(
            [sup.coordinates.lat, sup.coordinates.lng],
            {
              radius: 7,
              color: '#F0F6FA',
              weight: 2,
              fillColor: '#4A9EFF',
              fillOpacity: 0.95,
            }
          );
          marker.bindPopup(
            `<strong>${sup.name}</strong><br/>${sup.district}<br/>Lead Time: ${sup.leadTimeMinutes} min`
          );
          marker.on('click', () => {
            onSelectRef.current?.({
              kind: 'supplier',
              id: sup.id,
              title: sup.name,
              subtitle: sup.district,
              tone: 'blue',
              metrics: [
                {
                  label: 'Location',
                  value: `${sup.coordinates.lat.toFixed(4)}°N, ${sup.coordinates.lng.toFixed(4)}°E`,
                },
                { label: 'Lead Time', value: `${sup.leadTimeMinutes} min` },
              ],
              detailList: items.map((i) => ({
                label: i.name,
                value: `${i.availableUnits} avail ${i.unitLabel}`,
              })),
            });
          });
          marker.addTo(group);
        }
      }

      if (showVehicles) {
        for (const veh of vehicles) {
          const fillColor =
            veh.status === 'available'
              ? '#53C99A'
              : veh.status === 'maintenance'
                ? '#E9AE58'
                : '#38D6C3';
          const marker = L.circleMarker(
            [veh.coordinates.lat, veh.coordinates.lng],
            {
              radius: 6,
              color: '#081522',
              weight: 2,
              fillColor,
              fillOpacity: 1,
            }
          );
          marker.bindPopup(
            `<strong>${veh.callSign}</strong><br/>${veh.type}<br/>Status: ${veh.status.toUpperCase()}<br/>Payload: ${veh.currentLoadKg}/${veh.maxWeightKg} kg`
          );
          marker.on('click', () => {
            onSelectRef.current?.({
              kind: 'vehicle',
              id: veh.id,
              title: veh.callSign,
              subtitle: veh.type,
              tone:
                veh.status === 'available'
                  ? 'green'
                  : veh.status === 'maintenance'
                    ? 'amber'
                    : 'teal',
              metrics: [
                { label: 'Vehicle ID', value: veh.id },
                { label: 'Capacity', value: `${veh.maxWeightKg} kg` },
                { label: 'Availability', value: veh.status.toUpperCase() },
                {
                  label: 'Assigned Delivery',
                  value: veh.assignedDeliveryId ?? 'Unassigned',
                },
              ],
            });
          });
          marker.addTo(group);
        }
      }
    } catch {
      // Keep UI responsive even if Leaflet vector layer rendering is unavailable
    }
  }, [
    locations,
    incidents,
    suppliers,
    supplyItems,
    vehicles,
    corridors,
    showLocations,
    showSuppliers,
    showVehicles,
    showCorridors,
    mapReady,
  ]);

  return (
    <section
      aria-label="Interactive Flood Response Tactical Map Placeholder"
      className="resq-osm-dark rounded-lg border border-[#203849] bg-[#0C1C2B] p-4"
    >
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <MapPin className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#F0F6FA]">
            Interactive Map Placeholder — Flood Operations Sector (Telangana OSM)
          </h2>
          <StatusBadge variant="demo" customLabel="DEMO OVERLAY" />
          {basemapFallback && (
            <span className="rounded border border-[#E9AE58]/40 bg-[#E9AE58]/10 px-2 py-0.5 font-mono text-[10px] text-[#E9AE58]">
              OSM Tiles Offline — Coordinate Grid Fallback
            </span>
          )}
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Map layer controls"
        >
          <span className="mr-1 inline-flex items-center gap-1 text-xs text-[#9DB1BF]">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            Layers:
          </span>
          <button
            type="button"
            aria-pressed={showLocations}
            onClick={() => setShowLocations((v) => !v)}
            className={`rounded border px-2 py-1 text-xs font-medium transition ${
              showLocations
                ? 'border-[#EF6464]/50 bg-[#EF6464]/15 text-[#F0F6FA]'
                : 'border-[#203849] bg-[#081522] text-[#9DB1BF]'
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
                : 'border-[#203849] bg-[#081522] text-[#9DB1BF]'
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
                : 'border-[#203849] bg-[#081522] text-[#9DB1BF]'
            }`}
          >
            Vehicles ({vehicles.length})
          </button>
          <button
            type="button"
            aria-pressed={showCorridors}
            onClick={() => setShowCorridors((v) => !v)}
            className={`rounded border px-2 py-1 text-xs font-medium transition ${
              showCorridors
                ? 'border-[#38D6C3]/50 bg-[#38D6C3]/15 text-[#F0F6FA]'
                : 'border-[#203849] bg-[#081522] text-[#9DB1BF]'
            }`}
          >
            Corridors ({corridors.length})
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className={`w-full overflow-hidden rounded-lg border border-[#203849] bg-[#081522] ${heightClass}`}
        role="img"
        aria-label="OpenStreetMap Leaflet tactical map of Telangana India including Bhongir/Yadadri and Hyderabad flood sector overlays"
      />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#9DB1BF]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EF6464]" aria-hidden="true" />
            Flood Zone / Blocked Road
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E9AE58]" aria-hidden="true" />
            Warning / Restricted Corridor
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#4A9EFF]" aria-hidden="true" />
            Supplier Hub
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#53C99A]" aria-hidden="true" />
            Passable Route / Available Unit
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#9DB1BF]">
          OpenStreetMap Basemap • Telangana Statewide Coverage • No live GPS
        </span>
      </div>
    </section>
  );
}
