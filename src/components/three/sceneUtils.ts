import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { AffectedLocation, Supplier, Vehicle } from '@/types/emergency';

export const WORLD_WIDTH = 24;
export const WORLD_DEPTH = 18;

export const TELANGANA_BOUNDS: [[number, number], [number, number]] = [
  [77.22, 15.82],
  [81.32, 19.92],
];

export const TELANGANA_REGIONS: Array<{
  id: string;
  label: string;
  coords: { lat: number; lng: number };
  zoom: number;
}> = [
  {
    id: 'telangana-state',
    label: 'Telangana Statewide',
    coords: { lat: 17.85, lng: 79.1 },
    zoom: 7.1,
  },
  {
    id: 'bhongir-yadadri',
    label: 'Bhongir / Yadadri',
    coords: { lat: 17.5108, lng: 78.8889 },
    zoom: 11.4,
  },
  {
    id: 'hyderabad-ops',
    label: 'Hyderabad / Musi Sector',
    coords: { lat: 17.3925, lng: 78.49 },
    zoom: 11.8,
  },
  {
    id: 'warangal',
    label: 'Warangal',
    coords: { lat: 17.9689, lng: 79.5941 },
    zoom: 11.0,
  },
  {
    id: 'nalgonda',
    label: 'Nalgonda',
    coords: { lat: 17.0575, lng: 79.2684 },
    zoom: 11.0,
  },
  {
    id: 'karimnagar',
    label: 'Karimnagar',
    coords: { lat: 18.4386, lng: 79.1288 },
    zoom: 11.0,
  },
  {
    id: 'khammam',
    label: 'Khammam',
    coords: { lat: 17.2473, lng: 80.1514 },
    zoom: 11.0,
  },
  {
    id: 'nizamabad',
    label: 'Nizamabad',
    coords: { lat: 18.6725, lng: 78.0941 },
    zoom: 11.0,
  },
];

export interface GeoBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export function detectWebGLSupport(): boolean {
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    return false;
  }
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getAdaptivePixelRatio(): number {
  if (typeof window === 'undefined') return 1;
  const isSmallScreen = window.innerWidth < 768;
  return Math.min(window.devicePixelRatio || 1, isSmallScreen ? 1.25 : 1.75);
}

function mercY(latDeg: number): number {
  const rad = (Math.max(-85, Math.min(85, latDeg)) * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

function invMercY(y: number): number {
  return (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * (180 / Math.PI);
}

export function computeGeoBounds(
  locations: AffectedLocation[],
  suppliers: Supplier[],
  vehicles: Vehicle[]
): GeoBounds {
  const pts = [
    ...locations.map((l) => l.coordinates),
    ...suppliers.map((s) => s.coordinates),
    ...vehicles.map((v) => v.coordinates),
  ];
  if (pts.length === 0) {
    return { minLat: 17.34, maxLat: 17.448, minLng: 78.41, maxLng: 78.57 };
  }
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  return {
    minLat: Math.min(...lats) - 0.012,
    maxLat: Math.max(...lats) + 0.012,
    minLng: Math.min(...lngs) - 0.012,
    maxLng: Math.max(...lngs) + 0.012,
  };
}

export function projectCoord(
  lat: number,
  lng: number,
  b: GeoBounds
): { x: number; z: number } {
  const nx = (lng - b.minLng) / Math.max(0.0001, b.maxLng - b.minLng);
  const northMerc = mercY(b.maxLat);
  const southMerc = mercY(b.minLat);
  const ptMerc = mercY(lat);
  const nz = (ptMerc - southMerc) / Math.max(0.00001, northMerc - southMerc);
  return {
    x: (nx - 0.5) * WORLD_WIDTH,
    z: (0.5 - nz) * WORLD_DEPTH,
  };
}

export function unprojectCoord(
  x: number,
  z: number,
  b: GeoBounds
): { lat: number; lng: number } {
  const nx = x / WORLD_WIDTH + 0.5;
  const nz = 0.5 - z / WORLD_DEPTH;
  const lng = b.minLng + nx * (b.maxLng - b.minLng);
  const southMerc = mercY(b.minLat);
  const northMerc = mercY(b.maxLat);
  const lat = invMercY(southMerc + nz * (northMerc - southMerc));
  return { lat, lng };
}

export function terrainElevation(_x = 0, _z = 0): number {
  // Flat reference datum unless backed by real DEM elevation data
  return 0;
}

/**
 * Reusable miniature 3D emergency transport group (chassis, cab, wheels/hull).
 */
export function buildEmergencyVehicleGroup(
  vehicleType: string,
  colorHex: string,
  emissiveIntensity: number,
  scale = 1
): THREE.Group {
  const group = new THREE.Group();
  const isHeavy = /heavy/i.test(vehicleType);
  const isAmphibious = /amphibious/i.test(vehicleType);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity,
    roughness: 0.38,
    metalness: 0.25,
  });
  const cabMat = new THREE.MeshStandardMaterial({
    color: '#F0F6FA',
    roughness: 0.3,
    metalness: 0.2,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#0B1B2A',
    roughness: 0.7,
  });

  const length = isHeavy ? 0.62 : isAmphibious ? 0.56 : 0.48;
  const width = isHeavy ? 0.3 : 0.26;
  const height = isHeavy ? 0.22 : 0.18;

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(length, height, width),
    bodyMat
  );
  hull.position.y = 0.14;
  hull.castShadow = true;
  group.add(hull);

  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(length * 0.36, height * 0.8, width * 0.88),
    cabMat
  );
  cab.position.set(length * 0.26, 0.25, 0);
  cab.castShadow = true;
  group.add(cab);

  if (!isAmphibious) {
    const wheelGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8);
    wheelGeo.rotateX(Math.PI / 2);
    const offsets: Array<[number, number]> = [
      [-length * 0.32, width * 0.52],
      [-length * 0.32, -width * 0.52],
      [length * 0.32, width * 0.52],
      [length * 0.32, -width * 0.52],
    ];
    for (const [wx, wz] of offsets) {
      const wheel = new THREE.Mesh(wheelGeo, darkMat);
      wheel.position.set(wx, 0.06, wz);
      group.add(wheel);
    }
  } else {
    const pontoon = new THREE.Mesh(
      new THREE.BoxGeometry(length * 1.06, 0.08, width * 1.15),
      darkMat
    );
    pontoon.position.y = 0.05;
    group.add(pontoon);
  }

  group.scale.setScalar(scale);
  return group;
}

/**
 * Reusable 3D supplier facility group with warehouse bay and stock gauge pillar.
 */
export function buildSupplierFacilityGroup(
  colorHex: string,
  stockRatio: number,
  emissiveIntensity: number
): THREE.Group {
  const group = new THREE.Group();

  const baseMat = new THREE.MeshStandardMaterial({
    color: '#102535',
    roughness: 0.6,
    metalness: 0.25,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity,
    roughness: 0.35,
  });

  const warehouse = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.34, 0.56),
    baseMat
  );
  warehouse.position.y = 0.17;
  warehouse.castShadow = true;
  group.add(warehouse);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.07, 0.6),
    roofMat
  );
  roof.position.y = 0.36;
  group.add(roof);

  const gaugeHeight = Math.max(0.14, Math.min(0.85, stockRatio * 0.85));
  const gaugeColor = stockRatio < 0.25 ? '#E9AE58' : '#38D6C3';
  const gauge = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, gaugeHeight, 0.14),
    new THREE.MeshStandardMaterial({
      color: gaugeColor,
      emissive: gaugeColor,
      emissiveIntensity: 0.3,
    })
  );
  gauge.position.set(0.24, 0.36 + gaugeHeight / 2, 0.18);
  group.add(gauge);

  return group;
}

/**
 * Reusable 3D emergency shelter + severity beacon pillar.
 */
export function buildEmergencyShelterGroup(
  colorHex: string,
  floodDepthMeters: number,
  emissiveIntensity: number
): THREE.Group {
  const group = new THREE.Group();

  const shelterMat = new THREE.MeshStandardMaterial({
    color: '#153044',
    roughness: 0.55,
    metalness: 0.2,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity,
    roughness: 0.3,
  });

  const shelter = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.24, 0.46),
    shelterMat
  );
  shelter.position.y = 0.12;
  shelter.castShadow = true;
  group.add(shelter);

  const pillarHeight = 0.7 + floodDepthMeters * 0.52;
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.15, pillarHeight, 8),
    beaconMat
  );
  beacon.position.y = 0.24 + pillarHeight / 2;
  group.add(beacon);

  return group;
}

export function disposeThreeScene(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  controls?: OrbitControls
): void {
  controls?.dispose();
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    } else if (obj instanceof THREE.Line) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
  renderer.dispose();
}
