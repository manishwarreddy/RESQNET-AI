import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  buildEmergencyVehicleGroup,
  disposeThreeScene,
  getAdaptivePixelRatio,
  prefersReducedMotion,
} from '@/components/three/sceneUtils';
import type { Vehicle } from '@/types/emergency';

interface FleetCanvasWebGLProps {
  vehicles: Vehicle[];
  selectedVehicleId: string | null;
  cameraResetTick: number;
  onSelectVehicle: (vehicleId: string) => void;
  onWebGLUnavailable: () => void;
}

const DEFAULT_CAM = new THREE.Vector3(0, 7.2, 11.5);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.3, 0);

function colorForVehicle(status: Vehicle['status']): string {
  switch (status) {
    case 'available':
      return '#53C99A';
    case 'en_route':
      return '#38D6C3';
    case 'assigned':
      return '#4A9EFF';
    case 'maintenance':
      return '#E9AE58';
  }
}

export default function FleetCanvasWebGL({
  vehicles,
  selectedVehicleId,
  cameraResetTick,
  onSelectVehicle,
  onWebGLUnavailable,
}: FleetCanvasWebGLProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const onSelectRef = useRef(onSelectVehicle);
  onSelectRef.current = onSelectVehicle;
  const onFailRef = useRef(onWebGLUnavailable);
  onFailRef.current = onWebGLUnavailable;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const testCanvas = document.createElement('canvas');
    if (!(testCanvas.getContext('webgl2') || testCanvas.getContext('webgl'))) {
      onFailRef.current();
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      onFailRef.current();
      return;
    }

    const width = Math.max(300, host.clientWidth || 720);
    const height = Math.max(240, host.clientHeight || 320);

    renderer.setSize(width, height);
    renderer.setPixelRatio(getAdaptivePixelRatio());
    renderer.setClearColor('#07111D', 1);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#07111D', 16, 36);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 70);
    camera.position.copy(DEFAULT_CAM);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 5;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.target.copy(DEFAULT_TARGET);
    controlsRef.current = controls;

    scene.add(new THREE.AmbientLight('#9DB1BF', 1.25));
    const key = new THREE.DirectionalLight('#F0F6FA', 1.35);
    key.position.set(8, 12, 10);
    scene.add(key);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 9),
      new THREE.MeshStandardMaterial({ color: '#0B1B2A', roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.15;
    scene.add(floor);

    const grid = new THREE.GridHelper(16, 16, '#203849', '#102535');
    grid.position.y = -0.14;
    scene.add(grid);

    const interactiveMeshes: THREE.Object3D[] = [];
    const cols = 3;
    const spacingX = 4.2;
    const spacingZ = 3.6;

    vehicles.forEach((veh, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = (col - 1) * spacingX;
      const z = (row - 0.5) * spacingZ;
      const colorHex = colorForVehicle(veh.status);
      const isSelected = selectedVehicleId === veh.id;

      // Staging bay pad
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.12, 2.0),
        new THREE.MeshStandardMaterial({
          color: '#102535',
          roughness: 0.55,
          metalness: 0.25,
        })
      );
      pad.position.set(x, -0.08, z);
      pad.userData.vehicleId = veh.id;
      scene.add(pad);
      interactiveMeshes.push(pad);

      // Status perimeter frame
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.05, 1.16, 4),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: isSelected ? 0.95 : 0.5,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.rotation.z = Math.PI / 4;
      ring.position.set(x, 0.0, z);
      scene.add(ring);

      // 3D vehicle model (scaled cleanly for staging bay inspection)
      const vehGroup = buildEmergencyVehicleGroup(
        veh.type,
        colorHex,
        isSelected ? 0.55 : 0.22,
        2.1
      );
      vehGroup.position.set(x - 0.2, 0.0, z);
      vehGroup.rotation.y = Math.PI / 8;
      vehGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.userData.vehicleId = veh.id;
          interactiveMeshes.push(child);
        }
      });
      scene.add(vehGroup);

      // Payload capacity gauge bar beside vehicle
      const loadRatio = Math.min(1, veh.currentLoadKg / Math.max(1, veh.maxWeightKg));
      const barMax = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 1.1, 0.18),
        new THREE.MeshStandardMaterial({
          color: '#203849',
          transparent: true,
          opacity: 0.35,
        })
      );
      barMax.position.set(x + 0.95, 0.55, z - 0.55);
      scene.add(barMax);

      if (loadRatio > 0) {
        const fillH = Math.max(0.08, loadRatio * 1.1);
        const barFill = new THREE.Mesh(
          new THREE.BoxGeometry(0.19, fillH, 0.19),
          new THREE.MeshStandardMaterial({
            color: '#38D6C3',
            emissive: '#38D6C3',
            emissiveIntensity: 0.35,
          })
        );
        barFill.position.set(x + 0.95, fillH / 2, z - 0.55);
        scene.add(barFill);
      }
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const pick = (ev: PointerEvent): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      return (hits[0]?.object.userData.vehicleId as string | undefined) ?? null;
    };

    const handleClick = (ev: PointerEvent) => {
      const id = pick(ev);
      if (id) onSelectRef.current(id);
    };
    const handleMove = (ev: PointerEvent) => {
      renderer.domElement.style.cursor = pick(ev) ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('click', handleClick);
    renderer.domElement.addEventListener('pointermove', handleMove);

    const resizeObserver = new ResizeObserver(() => {
      if (!host) return;
      const w = Math.max(300, host.clientWidth);
      const h = Math.max(240, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(host);

    const reduced = prefersReducedMotion();
    let frameId = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (!reduced && cameraRef.current && selectedVehicleId) {
        // Focus target smoothly on selected bay
        const idx = vehicles.findIndex((v) => v.id === selectedVehicleId);
        if (idx >= 0) {
          const tx = ((idx % cols) - 1) * spacingX;
          const tz = (Math.floor(idx / cols) - 0.5) * spacingZ;
          controls.target.lerp(new THREE.Vector3(tx, 0.3, tz), 0.08);
        }
      }
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('click', handleClick);
      renderer.domElement.removeEventListener('pointermove', handleMove);
      disposeThreeScene(scene, renderer, controls);
    };
  }, [vehicles, selectedVehicleId]);

  useEffect(() => {
    if (cameraResetTick === 0) return;
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.copy(DEFAULT_CAM);
      controlsRef.current.target.copy(DEFAULT_TARGET);
      controlsRef.current.update();
    }
  }, [cameraResetTick]);

  return (
    <div
      ref={hostRef}
      className="h-full w-full"
      aria-label="Interactive Three.js 3D emergency fleet monitoring bay"
    />
  );
}
