import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  disposeThreeScene,
  getAdaptivePixelRatio,
  prefersReducedMotion,
} from '@/components/three/sceneUtils';

export interface AnalyticsBarDatum {
  id: string;
  group: string;
  label: string;
  primaryLabel: string;
  primaryValue: number;
  secondaryLabel: string;
  secondaryValue: number;
  primaryColor: string;
  secondaryColor: string;
}

interface AnalyticsCanvasWebGLProps {
  bars: AnalyticsBarDatum[];
  cameraResetTick: number;
  onSelectBar: (bar: AnalyticsBarDatum | null) => void;
  onWebGLUnavailable: () => void;
}

const DEFAULT_CAM = new THREE.Vector3(8.5, 7.5, 11.2);
const DEFAULT_TARGET = new THREE.Vector3(0, 1.3, 0);

export default function AnalyticsCanvasWebGL({
  bars,
  cameraResetTick,
  onSelectBar,
  onWebGLUnavailable,
}: AnalyticsCanvasWebGLProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const onSelectRef = useRef(onSelectBar);
  onSelectRef.current = onSelectBar;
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
    const height = Math.max(260, host.clientHeight || 360);

    renderer.setSize(width, height);
    renderer.setPixelRatio(getAdaptivePixelRatio());
    renderer.setClearColor('#07111D', 1);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#07111D', 16, 38);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 70);
    camera.position.copy(DEFAULT_CAM);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 6;
    controls.maxDistance = 20;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.target.copy(DEFAULT_TARGET);
    controlsRef.current = controls;

    scene.add(new THREE.AmbientLight('#9DB1BF', 1.25));
    const key = new THREE.DirectionalLight('#F0F6FA', 1.35);
    key.position.set(10, 14, 9);
    scene.add(key);

    const grid = new THREE.GridHelper(16, 16, '#203849', '#0F2233');
    scene.add(grid);

    const maxValue = Math.max(
      1,
      ...bars.flatMap((b) => [b.primaryValue, b.secondaryValue])
    );

    const interactiveMeshes: THREE.Object3D[] = [];
    const spacing = 2.4;
    const offsetX = ((bars.length - 1) * spacing) / 2;

    bars.forEach((datum, idx) => {
      const x = idx * spacing - offsetX;
      const h1 = Math.max(0.12, (datum.primaryValue / maxValue) * 4.4);
      const h2 = Math.max(0.12, (datum.secondaryValue / maxValue) * 4.4);

      const pedestal = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 0.1, 1.4),
        new THREE.MeshStandardMaterial({ color: '#102535', roughness: 0.7 })
      );
      pedestal.position.set(x, 0.05, 0);
      scene.add(pedestal);

      const bar1 = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, h1, 0.58),
        new THREE.MeshStandardMaterial({
          color: datum.primaryColor,
          emissive: datum.primaryColor,
          emissiveIntensity: 0.25,
          roughness: 0.35,
        })
      );
      bar1.position.set(x - 0.36, 0.1 + h1 / 2, 0);
      bar1.userData.bar = datum;
      scene.add(bar1);
      interactiveMeshes.push(bar1);

      const bar2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, h2, 0.58),
        new THREE.MeshStandardMaterial({
          color: datum.secondaryColor,
          emissive: datum.secondaryColor,
          emissiveIntensity: 0.22,
          roughness: 0.35,
        })
      );
      bar2.position.set(x + 0.36, 0.1 + h2 / 2, 0);
      bar2.userData.bar = datum;
      scene.add(bar2);
      interactiveMeshes.push(bar2);
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const pick = (ev: PointerEvent): AnalyticsBarDatum | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      return (hits[0]?.object.userData.bar as AnalyticsBarDatum | undefined) ?? null;
    };

    const handleClick = (ev: PointerEvent) => {
      const picked = pick(ev);
      if (picked) onSelectRef.current(picked);
    };
    const handleMove = (ev: PointerEvent) => {
      renderer.domElement.style.cursor = pick(ev) ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('click', handleClick);
    renderer.domElement.addEventListener('pointermove', handleMove);

    const resizeObserver = new ResizeObserver(() => {
      if (!host) return;
      const w = Math.max(300, host.clientWidth);
      const h = Math.max(260, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(host);

    const reduced = prefersReducedMotion();
    let frameId = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (!reduced) {
        controls.autoRotate = false;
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
  }, [bars]);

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
      aria-label="Interactive Three.js 3D operational analytics bar chart"
    />
  );
}
