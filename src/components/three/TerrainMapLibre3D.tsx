import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  prefersReducedMotion,
  TELANGANA_BOUNDS,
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

export type MapCameraMode = '3d_terrain' | 'top_down';
export type OsmTileTheme = 'dark_navy' | 'standard_osm';

export interface TerrainInspectItem {
  kind: 'incident' | 'location' | 'supplier' | 'vehicle' | 'corridor';
  id: string;
  title: string;
  subtitle: string;
  metrics: Array<{ label: string; value: string }>;
  detailList?: Array<{ label: string; value: string }>;
  tone: 'red' | 'amber' | 'teal' | 'blue' | 'green';
}

export interface MapTelemetryStatus {
  basemapSource: 'openstreetmap' | 'fallback_grid';
  elevationSource: 'loading' | 'terrarium_dem' | 'flat_map';
  zoom: number;
  pitch: number;
}

interface TerrainMapLibre3DProps {
  cameraMode: MapCameraMode;
  osmTheme: OsmTileTheme;
  locations: AffectedLocation[];
  incidents: Incident[];
  suppliers: Supplier[];
  supplyItems: SupplyItem[];
  vehicles: Vehicle[];
  corridors: RoadCorridor[];
  deliveries: Delivery[];
  showLocations: boolean;
  showSuppliers: boolean;
  showVehicles: boolean;
  showCorridors: boolean;
  highlightedSupplierId?: string | null;
  highlightedDeliveryId?: string | null;
  selectedId?: string | null;
  focusTarget?: { coords: Coordinates; zoom?: number; seq: number } | null;
  fitTelanganaTick: number;
  resetCameraTick: number;
  onSelect: (item: TerrainInspectItem | null) => void;
  onHoverCoords?: (coords: Coordinates | null) => void;
  onStatusChange?: (status: MapTelemetryStatus) => void;
  onWebGLUnavailable: () => void;
}

function buildPolygonCircle(
  lng: number,
  lat: number,
  radiusKm: number,
  steps = 36
): number[][] {
  const pts: number[][] = [];
  const dLat = radiusKm / 111.32;
  const dLng = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    pts.push([lng + Math.cos(theta) * dLng, lat + Math.sin(theta) * dLat]);
  }
  return pts;
}

function buildSupplierPrism(lng: number, lat: number, halfSpan = 0.0022): number[][] {
  return [
    [lng - halfSpan, lat - halfSpan],
    [lng + halfSpan, lat - halfSpan],
    [lng + halfSpan, lat + halfSpan],
    [lng - halfSpan, lat + halfSpan],
    [lng - halfSpan, lat - halfSpan],
  ];
}

export default function TerrainMapLibre3D({
  cameraMode,
  osmTheme,
  locations,
  incidents,
  suppliers,
  supplyItems,
  vehicles,
  corridors,
  deliveries,
  showLocations,
  showSuppliers,
  showVehicles,
  showCorridors,
  highlightedSupplierId = null,
  highlightedDeliveryId = null,
  selectedId = null,
  focusTarget = null,
  fitTelanganaTick,
  resetCameraTick,
  onSelect,
  onHoverCoords,
  onStatusChange,
  onWebGLUnavailable,
}: TerrainMapLibre3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapLoadedRef = useRef(false);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onHoverRef = useRef(onHoverCoords);
  onHoverRef.current = onHoverCoords;
  const onStatusRef = useRef(onStatusChange);
  onStatusRef.current = onStatusChange;
  const onFailRef = useRef(onWebGLUnavailable);
  onFailRef.current = onWebGLUnavailable;

  const inspectLookupRef = useRef<Map<string, TerrainInspectItem>>(new Map());

  // Initialize MapLibre GL once cleanly
  useEffect(() => {
    const host = hostRef.current;
    if (!host || mapRef.current) return;

    const testCanvas = document.createElement('canvas');
    if (!(testCanvas.getContext('webgl2') || testCanvas.getContext('webgl'))) {
      onFailRef.current();
      return;
    }

    const reduced = prefersReducedMotion();
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: host,
        center: [79.1, 17.85],
        zoom: 7.1,
        pitch: cameraMode === '3d_terrain' ? 44 : 0,
        bearing: cameraMode === '3d_terrain' ? -10 : 0,
        maxPitch: 75,
        minZoom: 5.5,
        maxZoom: 18,
        attributionControl: false,
        style: {
          version: 8,
          sources: {
            'osm-raster': {
              type: 'raster',
              tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
              tileSize: 256,
              attribution: '&copy; OpenStreetMap contributors',
            },
            'terrarium-dem': {
              type: 'raster-dem',
              tiles: [
                'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
              ],
              encoding: 'terrarium',
              tileSize: 256,
              maxzoom: 14,
            },
          },
          layers: [
            {
              id: 'osm-base',
              type: 'raster',
              source: 'osm-raster',
              paint:
                osmTheme === 'dark_navy'
                  ? {
                      'raster-brightness-min': 0.0,
                      'raster-brightness-max': 0.85,
                      'raster-contrast': 0.12,
                      'raster-saturation': -0.55,
                      'raster-hue-rotate': 195,
                    }
                  : {},
            },
          ],
          terrain: {
            source: 'terrarium-dem',
            exaggeration: 1.5,
          },
        },
      });
    } catch {
      onFailRef.current();
      return;
    }

    map.addControl(
      new maplibregl.NavigationControl({ visualizePitch: true }),
      'top-right'
    );
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');
    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution:
          'Telangana OSM Extent • Elevation: Mapzen/AWS Terrarium DEM • Synthetic DEMO Overlays',
      }),
      'bottom-right'
    );

    const statusState: MapTelemetryStatus = {
      basemapSource: 'openstreetmap',
      elevationSource: 'loading',
      zoom: 7.1,
      pitch: cameraMode === '3d_terrain' ? 44 : 0,
    };

    const emitStatus = () => {
      statusState.zoom = Number(map.getZoom().toFixed(1));
      statusState.pitch = Math.round(map.getPitch());
      onStatusRef.current?.({ ...statusState });
    };

    let demConfirmed = false;
    map.on('sourcedata', (e: maplibregl.MapSourceDataEvent) => {
      if (e.sourceId === 'terrarium-dem' && e.isSourceLoaded && !demConfirmed) {
        demConfirmed = true;
        statusState.elevationSource = 'terrarium_dem';
        emitStatus();
      }
    });

    map.on('error', (e: maplibregl.ErrorEvent & { sourceId?: string }) => {
      const errMsg = String(e?.error?.message ?? '');
      if (errMsg.includes('terrarium') || e.sourceId === 'terrarium-dem') {
        statusState.elevationSource = 'flat_map';
        try {
          map.setTerrain(null);
        } catch {
          // ignore
        }
        emitStatus();
      }
      if (e.sourceId === 'osm-raster') {
        statusState.basemapSource = 'fallback_grid';
        emitStatus();
      }
    });

    map.on('load', () => {
      mapLoadedRef.current = true;
      map.fitBounds(TELANGANA_BOUNDS, {
        padding: 28,
        pitch: cameraMode === '3d_terrain' ? 44 : 0,
        bearing: cameraMode === '3d_terrain' ? -10 : 0,
        duration: reduced ? 0 : 700,
      });

      // Empty GeoJSON sources populated reactively
      map.addSource('flood-zones-src', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addSource('corridors-src', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addSource('suppliers-extrusion-src', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addSource('telangana-context-src', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: TELANGANA_REGIONS.filter(
            (r) => r.id !== 'telangana-state'
          ).map((r) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [r.coords.lng, r.coords.lat] },
            properties: { label: r.label },
          })),
        },
      });

      // Flood extent fill + outline
      map.addLayer({
        id: 'flood-zones-fill',
        type: 'fill',
        source: 'flood-zones-src',
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': 0.24,
        },
      });
      map.addLayer({
        id: 'flood-zones-outline',
        type: 'line',
        source: 'flood-zones-src',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 2,
          'line-opacity': 0.85,
        },
      });

      // Road corridors (passable / restricted / blocked)
      map.addLayer({
        id: 'corridors-line',
        type: 'line',
        source: 'corridors-src',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['case', ['==', ['get', 'highlighted'], true], 6, 3.8],
          'line-opacity': 0.92,
        },
      });

      // 3D Extruded Supplier Warehouses
      map.addLayer({
        id: 'suppliers-extrusion',
        type: 'fill-extrusion',
        source: 'suppliers-extrusion-src',
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-base': 0,
          'fill-extrusion-opacity': 0.88,
        },
      });

      // Telangana regional context labels (Bhongir/Yadadri, Warangal, Nalgonda, etc.)
      map.addLayer({
        id: 'telangana-context-points',
        type: 'circle',
        source: 'telangana-context-src',
        paint: {
          'circle-radius': 4.5,
          'circle-color': '#0C1C2B',
          'circle-stroke-color': '#38D6C3',
          'circle-stroke-width': 1.6,
        },
      });
      map.addLayer({
        id: 'telangana-context-labels',
        type: 'symbol',
        source: 'telangana-context-src',
        layout: {
          'text-field': ['get', 'label'],
          'text-size': 11,
          'text-offset': [0, 1.15],
          'text-anchor': 'top',
        },
        paint: {
          'text-color': osmTheme === 'dark_navy' ? '#F0F6FA' : '#081522',
          'text-halo-color': osmTheme === 'dark_navy' ? '#081522' : '#F0F6FA',
          'text-halo-width': 1.5,
        },
      });

      // Click handlers on GeoJSON corridors and flood zones
      map.on('click', 'corridors-line', (e: maplibregl.MapLayerMouseEvent) => {
        const featId = e.features?.[0]?.properties?.id as string | undefined;
        if (featId && inspectLookupRef.current.has(featId)) {
          onSelectRef.current(inspectLookupRef.current.get(featId)!);
        }
      });
      map.on('click', 'flood-zones-fill', (e: maplibregl.MapLayerMouseEvent) => {
        const featId = e.features?.[0]?.properties?.id as string | undefined;
        if (featId && inspectLookupRef.current.has(featId)) {
          onSelectRef.current(inspectLookupRef.current.get(featId)!);
        }
      });
      map.on('click', 'suppliers-extrusion', (e: maplibregl.MapLayerMouseEvent) => {
        const featId = e.features?.[0]?.properties?.id as string | undefined;
        if (featId && inspectLookupRef.current.has(featId)) {
          onSelectRef.current(inspectLookupRef.current.get(featId)!);
        }
      });

      ['corridors-line', 'flood-zones-fill', 'suppliers-extrusion'].forEach(
        (layerId) => {
          map.on('mouseenter', layerId, () => {
            map.getCanvas().style.cursor = 'pointer';
          });
          map.on('mouseleave', layerId, () => {
            map.getCanvas().style.cursor = '';
          });
        }
      );

      emitStatus();
    });

    map.on('moveend', emitStatus);
    map.on('mousemove', (e: maplibregl.MapMouseEvent) => {
      onHoverRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    });
    map.on('mouseout', () => onHoverRef.current?.(null));

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      mapLoadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Sync OSM tile theme dynamically without tearing down MapLibre
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    if (map.getLayer('osm-base')) {
      const isDark = osmTheme === 'dark_navy';
      map.setPaintProperty('osm-base', 'raster-brightness-max', isDark ? 0.85 : 1);
      map.setPaintProperty('osm-base', 'raster-contrast', isDark ? 0.12 : 0);
      map.setPaintProperty('osm-base', 'raster-saturation', isDark ? -0.55 : 0);
      map.setPaintProperty('osm-base', 'raster-hue-rotate', isDark ? 195 : 0);
    }
    if (map.getLayer('telangana-context-labels')) {
      const isDark = osmTheme === 'dark_navy';
      map.setPaintProperty(
        'telangana-context-labels',
        'text-color',
        isDark ? '#F0F6FA' : '#081522'
      );
      map.setPaintProperty(
        'telangana-context-labels',
        'text-halo-color',
        isDark ? '#081522' : '#F0F6FA'
      );
    }
  }, [osmTheme]);

  // Sync camera mode (3D Terrain vs Top-Down 2D)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const reduced = prefersReducedMotion();
    map.easeTo({
      pitch: cameraMode === '3d_terrain' ? 48 : 0,
      bearing: cameraMode === '3d_terrain' ? -10 : 0,
      duration: reduced ? 0 : 450,
    });
  }, [cameraMode]);

  // Fit Telangana statewide view
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fitTelanganaTick === 0) return;
    const reduced = prefersReducedMotion();
    map.fitBounds(TELANGANA_BOUNDS, {
      padding: 28,
      pitch: cameraMode === '3d_terrain' ? 42 : 0,
      bearing: cameraMode === '3d_terrain' ? -10 : 0,
      duration: reduced ? 0 : 650,
    });
  }, [fitTelanganaTick, cameraMode]);

  // Reset camera to default Telangana statewide view
  useEffect(() => {
    const map = mapRef.current;
    if (!map || resetCameraTick === 0) return;
    const reduced = prefersReducedMotion();
    map.fitBounds(TELANGANA_BOUNDS, {
      padding: 28,
      pitch: cameraMode === '3d_terrain' ? 44 : 0,
      bearing: cameraMode === '3d_terrain' ? -10 : 0,
      duration: reduced ? 0 : 650,
    });
  }, [resetCameraTick, cameraMode]);

  // Smooth flyTo when selecting a region, incident, supplier, corridor, or delivery
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    const reduced = prefersReducedMotion();
    map.flyTo({
      center: [focusTarget.coords.lng, focusTarget.coords.lat],
      zoom: focusTarget.zoom ?? 12.2,
      pitch: cameraMode === '3d_terrain' ? 52 : 0,
      duration: reduced ? 0 : 750,
    });
  }, [focusTarget, cameraMode]);

  // Sync GeoJSON layers + interactive DOM markers for Incidents, Suppliers, Vehicles, and Corridors
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const lookup = new Map<string, TerrainInspectItem>();
    const locMap = new Map(locations.map((l) => [l.id, l]));
    const activeRoutes = new Set(
      deliveries
        .filter((d) => d.status === 'in_transit' || d.status === 'dispatched')
        .map((d) => d.routeId)
    );
    const highlightedDelivery = deliveries.find(
      (d) => d.id === highlightedDeliveryId
    );

    // Build Flood Zone GeoJSON features
    const zoneFeatures = showLocations
      ? locations.map((loc) => {
          const isCritical = loc.floodDepthMeters >= 2.0;
          const color = isCritical ? '#EF6464' : '#E9AE58';
          const linkedIncidents = incidents.filter(
            (i) => i.locationId === loc.id
          );
          const primaryInc = linkedIncidents[0];
          const inspectItem: TerrainInspectItem = primaryInc
            ? {
                kind: 'incident',
                id: primaryInc.id,
                title: primaryInc.title,
                subtitle: `${loc.name} • ${loc.coordinates.lat.toFixed(4)}°N, ${loc.coordinates.lng.toFixed(4)}°E`,
                tone: isCritical ? 'red' : 'amber',
                metrics: [
                  { label: 'Incident ID', value: primaryInc.id },
                  { label: 'Severity', value: primaryInc.severity.toUpperCase() },
                  { label: 'Category', value: primaryInc.requiredCategory },
                  { label: 'Affected Area', value: loc.name },
                  {
                    label: 'Requirements',
                    value: `${primaryInc.allocatedUnits}/${primaryInc.requiredUnits} units`,
                  },
                  { label: 'Status', value: primaryInc.status.toUpperCase() },
                ],
                detailList: [
                  { label: 'Flood Depth', value: `${loc.floodDepthMeters} m` },
                  {
                    label: 'Affected Pop.',
                    value: `${primaryInc.affectedPeople.toLocaleString()} residents`,
                  },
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
                  { label: 'Vulnerability', value: `${loc.vulnerabilityScore}/10` },
                ],
              };
          lookup.set(loc.id, inspectItem);

          return {
            type: 'Feature' as const,
            geometry: {
              type: 'Polygon' as const,
              coordinates: [
                buildPolygonCircle(
                  loc.coordinates.lng,
                  loc.coordinates.lat,
                  Math.max(0.9, loc.floodDepthMeters * 0.7)
                ),
              ],
            },
            properties: {
              id: loc.id,
              color,
            },
          };
        })
      : [];

    // Build Corridor GeoJSON features
    const corridorFeatures = showCorridors
      ? corridors
          .filter((c) => c.path.length >= 2)
          .map((cor) => {
            const isHighlighted =
              selectedId === cor.id ||
              highlightedDelivery?.routeId === cor.id ||
              activeRoutes.has(cor.id);
            const assignedDel = deliveries.find((d) => d.routeId === cor.id);
            const assignedVeh = assignedDel
              ? vehicles.find((v) => v.id === assignedDel.vehicleId)
              : undefined;

            const inspectItem: TerrainInspectItem = {
              kind: 'corridor',
              id: cor.id,
              title: cor.name,
              subtitle: `${cor.fromId} → ${cor.toId}`,
              tone:
                cor.status === 'blocked'
                  ? 'red'
                  : cor.status === 'restricted'
                    ? 'amber'
                    : isHighlighted
                      ? 'teal'
                      : 'green',
              metrics: [
                { label: 'Route Status', value: cor.status.toUpperCase() },
                { label: 'Distance', value: `${cor.distanceKm} km (~${cor.estimatedMinutes} min)` },
                { label: 'Min Clearance', value: `${cor.minClearanceMeters} m` },
                {
                  label: 'Assigned Vehicle',
                  value: assignedVeh
                    ? `${assignedVeh.id} (${assignedVeh.callSign})`
                    : 'None assigned',
                },
              ],
              detailList: [{ label: 'Hazard Segment', value: cor.hazardNote }],
            };
            lookup.set(cor.id, inspectItem);

            const color =
              cor.status === 'blocked'
                ? '#EF6464'
                : cor.status === 'restricted'
                  ? '#E9AE58'
                  : isHighlighted
                    ? '#38D6C3'
                    : '#53C99A';

            return {
              type: 'Feature' as const,
              geometry: {
                type: 'LineString' as const,
                coordinates: cor.path.map((pt) => [pt.lng, pt.lat]),
              },
              properties: {
                id: cor.id,
                color,
                highlighted: isHighlighted,
              },
            };
          })
      : [];

    // Build 3D Extruded Supplier Prisms
    const supplierFeatures = showSuppliers
      ? suppliers.map((sup) => {
          const items = supplyItems.filter((i) => i.supplierId === sup.id);
          const totalUnits = items.reduce((s, i) => s + i.availableUnits, 0);
          const isHl =
            selectedId === sup.id ||
            highlightedSupplierId === sup.id ||
            highlightedDelivery?.supplierId === sup.id;

          const inspectItem: TerrainInspectItem = {
            kind: 'supplier',
            id: sup.id,
            title: sup.name,
            subtitle: `${sup.district}`,
            tone: 'blue',
            metrics: [
              {
                label: 'Location',
                value: `${sup.coordinates.lat.toFixed(4)}°N, ${sup.coordinates.lng.toFixed(4)}°E`,
              },
              { label: 'Operational', value: sup.operationalStatus.toUpperCase() },
              { label: 'Lead Time', value: `${sup.leadTimeMinutes} min` },
              { label: 'Total Available', value: `${totalUnits.toLocaleString()} units` },
            ],
            detailList: items.map((i) => ({
              label: `${i.name} (${i.category})`,
              value: `${i.availableUnits} avail / ${i.reservedUnits} resv ${i.unitLabel}`,
            })),
          };
          lookup.set(sup.id, inspectItem);

          return {
            type: 'Feature' as const,
            geometry: {
              type: 'Polygon' as const,
              coordinates: [
                buildSupplierPrism(sup.coordinates.lng, sup.coordinates.lat),
              ],
            },
            properties: {
              id: sup.id,
              color: isHl ? '#38D6C3' : '#4A9EFF',
              height: Math.max(180, Math.min(750, totalUnits * 0.9)),
            },
          };
        })
      : [];

    inspectLookupRef.current = lookup;

    const applySources = () => {
      (
        map.getSource('flood-zones-src') as maplibregl.GeoJSONSource | undefined
      )?.setData({ type: 'FeatureCollection', features: zoneFeatures });
      (
        map.getSource('corridors-src') as maplibregl.GeoJSONSource | undefined
      )?.setData({ type: 'FeatureCollection', features: corridorFeatures });
      (
        map.getSource('suppliers-extrusion-src') as
          | maplibregl.GeoJSONSource
          | undefined
      )?.setData({ type: 'FeatureCollection', features: supplierFeatures });
    };

    if (mapLoadedRef.current) {
      applySources();
    } else {
      map.once('load', applySources);
    }

    // Clear & re-mount interactive markers for incidents, suppliers & vehicles
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const addMarker = (
      lng: number,
      lat: number,
      label: string,
      bg: string,
      border: string,
      inspect: TerrainInspectItem
    ) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        'flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold shadow-md transition-transform hover:scale-105';
      btn.style.backgroundColor = bg;
      btn.style.borderColor = border;
      btn.style.color = '#F0F6FA';
      btn.textContent = label;
      btn.setAttribute('aria-label', `${inspect.kind}: ${inspect.title}`);
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onSelectRef.current(inspect);
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: 'center' })
        .setLngLat([lng, lat])
        .addTo(map);
      markersRef.current.push(marker);
    };

    // Incident Markers (distinct markers anchored to location coords)
    if (showLocations) {
      incidents.forEach((inc, idx) => {
        const loc = locMap.get(inc.locationId);
        if (!loc) return;
        const isCrit = inc.severity === 'critical';
        const color =
          inc.severity === 'critical'
            ? '#EF6464'
            : inc.severity === 'high'
              ? '#E9AE58'
              : '#38D6C3';
        const sameLocIdx = incidents
          .slice(0, idx)
          .filter((o) => o.locationId === inc.locationId).length;
        const offsetLat = loc.coordinates.lat + sameLocIdx * 0.004;
        const offsetLng = loc.coordinates.lng + sameLocIdx * 0.004;

        const inspect: TerrainInspectItem = {
          kind: 'incident',
          id: inc.id,
          title: inc.title,
          subtitle: `${loc.name} • ${loc.coordinates.lat.toFixed(4)}°N, ${loc.coordinates.lng.toFixed(4)}°E`,
          tone: isCrit ? 'red' : 'amber',
          metrics: [
            { label: 'Incident ID', value: inc.id },
            { label: 'Severity', value: inc.severity.toUpperCase() },
            { label: 'Type / Category', value: inc.requiredCategory },
            { label: 'Affected Area', value: loc.name },
            {
              label: 'Requirements',
              value: `${inc.allocatedUnits}/${inc.requiredUnits} units`,
            },
            { label: 'Status', value: inc.status.toUpperCase() },
          ],
          detailList: [
            { label: 'Flood Depth', value: `${loc.floodDepthMeters} m` },
            {
              label: 'Affected People',
              value: inc.affectedPeople.toLocaleString(),
            },
          ],
        };
        addMarker(
          offsetLng,
          offsetLat,
          `${inc.id} · ${inc.severity.toUpperCase()}`,
          '#0C1C2B',
          color,
          inspect
        );
      });
    }

    // Supplier Markers
    if (showSuppliers) {
      suppliers.forEach((sup) => {
        const inspect = lookup.get(sup.id);
        if (!inspect) return;
        addMarker(
          sup.coordinates.lng,
          sup.coordinates.lat,
          sup.id,
          '#102535',
          '#4A9EFF',
          inspect
        );
      });
    }

    // Vehicle Markers
    if (showVehicles) {
      vehicles.forEach((veh) => {
        const color =
          veh.status === 'available'
            ? '#53C99A'
            : veh.status === 'maintenance'
              ? '#E9AE58'
              : '#38D6C3';
        const inspect: TerrainInspectItem = {
          kind: 'vehicle',
          id: veh.id,
          title: veh.callSign,
          subtitle: `${veh.type} • ${veh.coordinates.lat.toFixed(4)}°N, ${veh.coordinates.lng.toFixed(4)}°E`,
          tone:
            veh.status === 'available'
              ? 'green'
              : veh.status === 'maintenance'
                ? 'amber'
                : 'teal',
          metrics: [
            { label: 'Vehicle ID', value: veh.id },
            {
              label: 'Capacity',
              value: `${veh.maxWeightKg.toLocaleString()} kg / ${veh.maxVolumeM3} m³`,
            },
            {
              label: 'Current Load',
              value: `${veh.currentLoadKg.toLocaleString()} kg`,
            },
            { label: 'Availability', value: veh.status.replace('_', ' ').toUpperCase() },
            {
              label: 'Assigned Delivery',
              value: veh.assignedDeliveryId ?? 'Unassigned',
            },
          ],
        };
        addMarker(
          veh.coordinates.lng + 0.0028,
          veh.coordinates.lat - 0.0022,
          veh.id,
          '#081522',
          color,
          inspect
        );
      });
    }
  }, [
    locations,
    incidents,
    suppliers,
    supplyItems,
    vehicles,
    corridors,
    deliveries,
    showLocations,
    showSuppliers,
    showVehicles,
    showCorridors,
    highlightedSupplierId,
    highlightedDeliveryId,
    selectedId,
  ]);

  return (
    <div
      ref={hostRef}
      className="h-full w-full"
      aria-label="Interactive MapLibre GL 3D Telangana emergency operations map"
    />
  );
}
