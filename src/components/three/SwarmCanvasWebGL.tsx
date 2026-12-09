import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  disposeThreeScene,
  getAdaptivePixelRatio,
  prefersReducedMotion,
} from '@/components/three/sceneUtils';
import type {
  SeverityLevel,
  SwarmAgentDefinitionOut,
  SwarmAgentExecutionOut,
  SwarmExecutionStatus,
} from '@/types/emergency';

interface SwarmCanvasWebGLProps {
  agents: Array<{
    defn: SwarmAgentDefinitionOut;
    exec: SwarmAgentExecutionOut | null;
  }>;
  incidentSeverity: SeverityLevel;
  cameraResetTick: number;
  selectedAgentId: string | null;
  onSelectAgent: (agentId: string) => void;
  onWebGLUnavailable: () => void;
}

const DEFAULT_CAM = new THREE.Vector3(0, 8.2, 11.2);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.4, 0);

const EDGES: Array<[string, string]> = [
  ['AGT-1-EMERGENCY', 'AGT-2-HAZARD'],
  ['AGT-1-EMERGENCY', 'AGT-3-SUPPLY'],
  ['AGT-2-HAZARD', 'AGT-3-SUPPLY'],
  ['AGT-2-HAZARD', 'AGT-4-PRIORITY'],
  ['AGT-3-SUPPLY', 'AGT-4-PRIORITY'],
  ['AGT-3-SUPPLY', 'AGT-5-ROUTE'],
  ['AGT-4-PRIORITY', 'AGT-5-ROUTE'],
  ['AGT-4-PRIORITY', 'AGT-6-LOGISTICS'],
  ['AGT-5-ROUTE', 'AGT-6-LOGISTICS'],
];

function colorForStatus(status: SwarmExecutionStatus): string {
  switch (status) {
    case 'RUNNING':
      return '#38D6C3';
    case 'COMPLETED':
      return '#53C99A';
    case 'FALLBACK':
    case 'NEEDS_HUMAN_REVIEW':
      return '#E9AE58';
    case 'FAILED':
      return '#EF6464';
    default:
      return '#203849';
  }
}

export default function SwarmCanvasWebGL({
  agents,
  incidentSeverity,
  cameraResetTick,
  selectedAgentId,
  onSelectAgent,
  onWebGLUnavailable,
}: SwarmCanvasWebGLProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const onSelectRef = useRef(onSelectAgent);
  onSelectRef.current = onSelectAgent;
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
    const reduced = prefersReducedMotion();

    renderer.setSize(width, height);
    renderer.setPixelRatio(getAdaptivePixelRatio());
    renderer.setClearColor('#07111D', 1);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#07111D', 16, 36);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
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

    scene.add(new THREE.AmbientLight('#9DB1BF', 1.2));
    const key = new THREE.DirectionalLight('#F0F6FA', 1.3);
    key.position.set(8, 12, 8);
    scene.add(key);

    // Base tactical ring grid
    const grid = new THREE.GridHelper(18, 18, '#203849', '#0F2233');
    grid.position.y = -0.5;
    scene.add(grid);

    // Central Incident Hologram
    const holoColor =
      incidentSeverity === 'critical'
        ? '#EF6464'
        : incidentSeverity === 'high'
          ? '#E9AE58'
          : '#4A9EFF';

    const hologram = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.95, 1),
      new THREE.MeshStandardMaterial({
        color: holoColor,
        emissive: holoColor,
        emissiveIntensity: 0.45,
        wireframe: true,
      })
    );
    hologram.position.set(0, 0.7, 0);
    scene.add(hologram);

    const holoCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({
        color: holoColor,
        emissive: holoColor,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.7,
      })
    );
    holoCore.position.set(0, 0.7, 0);
    scene.add(holoCore);

    // Arrange 6 Agents in a hexagonal operational ring around center
    const radius = 4.6;
    const nodePosMap = new Map<string, THREE.Vector3>();
    const statusMap = new Map<string, SwarmExecutionStatus>();
    const interactiveMeshes: THREE.Object3D[] = [];
    const runningNodes: THREE.Mesh[] = [];

    agents.forEach(({ defn, exec }, idx) => {
      const angle = (idx / Math.max(1, agents.length)) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const posVec = new THREE.Vector3(x, 0.4, z);
      nodePosMap.set(defn.agent_id, posVec);

      const status = exec?.status ?? defn.latest_status ?? 'PENDING';
      statusMap.set(defn.agent_id, status);
      const nodeColor = colorForStatus(status);
      const isSelected = selectedAgentId === defn.agent_id;

      // Pedestal
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 0.95, 0.22, 6),
        new THREE.MeshStandardMaterial({
          color: '#102535',
          roughness: 0.6,
          metalness: 0.3,
        })
      );
      pad.position.set(x, -0.35, z);
      scene.add(pad);

      // Node core
      const nodeMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.52, 0.72, 6),
        new THREE.MeshStandardMaterial({
          color: nodeColor,
          emissive: nodeColor,
          emissiveIntensity:
            status === 'RUNNING' ? 0.65 : isSelected ? 0.55 : status === 'PENDING' ? 0.08 : 0.3,
          roughness: 0.32,
          metalness: 0.25,
        })
      );
      nodeMesh.position.copy(posVec);
      nodeMesh.userData.agentId = defn.agent_id;
      scene.add(nodeMesh);
      interactiveMeshes.push(nodeMesh);

      if (status === 'RUNNING') {
        runningNodes.push(nodeMesh);
      }

      // Spoke line connecting agent node to central incident hologram
      const spokeGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0.7, 0),
        posVec,
      ]);
      const spoke = new THREE.Line(
        spokeGeo,
        new THREE.LineBasicMaterial({
          color: status === 'PENDING' ? '#203849' : nodeColor,
          transparent: true,
          opacity: status === 'PENDING' ? 0.35 : 0.75,
        })
      );
      scene.add(spoke);
    });

    // Dependency pathway tubes & real signal particles ONLY when an agent is RUNNING
    const activeParticles: Array<{
      mesh: THREE.Mesh;
      curve: THREE.LineCurve3;
      offset: number;
    }> = [];

    for (const [fromId, toId] of EDGES) {
      const fromVec = nodePosMap.get(fromId);
      const toVec = nodePosMap.get(toId);
      if (!fromVec || !toVec) continue;

      const targetStatus = statusMap.get(toId) ?? 'PENDING';
      const isEdgeActive = targetStatus === 'RUNNING';
      const edgeColor =
        targetStatus === 'PENDING' ? '#203849' : colorForStatus(targetStatus);

      const curve = new THREE.LineCurve3(fromVec, toVec);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 8, isEdgeActive ? 0.065 : 0.035, 6, false),
        new THREE.MeshStandardMaterial({
          color: edgeColor,
          emissive: edgeColor,
          emissiveIntensity: isEdgeActive ? 0.6 : 0.15,
        })
      );
      scene.add(tube);

      if (isEdgeActive && !reduced) {
        const particle = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 8, 8),
          new THREE.MeshBasicMaterial({ color: '#38D6C3' })
        );
        scene.add(particle);
        activeParticles.push({ mesh: particle, curve, offset: Math.random() });
      }
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const pick = (ev: PointerEvent): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      return (hits[0]?.object.userData.agentId as string | undefined) ?? null;
    };

    const handleClick = (ev: PointerEvent) => {
      const agentId = pick(ev);
      if (agentId) onSelectRef.current(agentId);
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

    let frameId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      if (!reduced) {
        hologram.rotation.y = t * 0.25;
        holoCore.rotation.y = -t * 0.4;

        for (const node of runningNodes) {
          const s = 1 + Math.sin(t * 4.0) * 0.08;
          node.scale.set(s, 1, s);
        }

        for (const p of activeParticles) {
          const u = (t * 0.9 + p.offset) % 1;
          p.mesh.position.copy(p.curve.getPoint(u));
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
  }, [agents, incidentSeverity, selectedAgentId]);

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
      aria-label="Interactive Three.js 3D six-agent coordination network"
    />
  );
}
