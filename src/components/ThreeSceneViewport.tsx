import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Activity } from 'lucide-react';
import type { NodeRegistryEntry } from '../utils/gametaMath';

interface ThreeSceneViewportProps {
  nodes: NodeRegistryEntry[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onPingNode: (nodeId: string) => Promise<void>;
}

type FinishPreset = 'obsidian' | 'titanium' | 'amber';
type CameraPreset = 'orbital' | 'top' | 'core';

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

function createRadialShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const shade = 110 + ((y * 37) % 36);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function createStageGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0D1118';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  const step = 32;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 510, 510);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

export const ThreeSceneViewport: React.FC<ThreeSceneViewportProps> = ({
  nodes,
  selectedNodeId,
  onSelectNode,
  onPingNode,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [finish, setFinish] = useState<FinishPreset>('obsidian');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('orbital');
  const [contextLost, setContextLost] = useState(false);

  const explodeRef = useRef(explodeFactor);
  explodeRef.current = explodeFactor;
  const finishRef = useRef(finish);
  finishRef.current = finish;
  const selectedIdRef = useRef(selectedNodeId);
  selectedIdRef.current = selectedNodeId;
  const onSelectRef = useRef(onSelectNode);
  onSelectRef.current = onSelectNode;
  const onPingRef = useRef(onPingNode);
  onPingRef.current = onPingNode;
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;

  const sceneActionsRef = useRef<{
    setCameraPreset: (preset: CameraPreset) => void;
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = mount.clientWidth || window.innerWidth;
    const height = mount.clientHeight || 640;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0d12);
    scene.fog = new THREE.FogExp2(0x0a0d12, 0.028);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 120);
    camera.position.set(7.5, 5.2, 8.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.35, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4;
    controls.maxDistance = 22;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;

    // 3-Point Warm/Cool Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x8fb8ff, 0x161b24, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe6c7, 2.2);
    keyLight.position.set(7, 11, 6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.camera.left = -9;
    keyLight.shadow.camera.right = 9;
    keyLight.shadow.camera.top = 9;
    keyLight.shadow.camera.bottom = -9;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.9);
    rimLight.position.set(-7, 5, -6);
    scene.add(rimLight);

    // Procedural Textures
    const bumpTex = createBrushedMetalTexture();
    const gridTex = createStageGridTexture();
    const shadowTex = createRadialShadowTexture();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    bumpTex.anisotropy = maxAniso;
    gridTex.anisotropy = maxAniso;

    // Ground Stage (extended beyond view + polygonOffset grid)
    const groundGeo = new THREE.CircleGeometry(36, 48);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: gridTex,
      roughness: 0.86,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    const shadowPlaneGeo = new THREE.CircleGeometry(2.6, 32);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const centralShadow = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    centralShadow.rotation.x = -Math.PI / 2;
    centralShadow.position.y = 0.015;
    scene.add(centralShadow);

    // Materials for Reactor Finishes
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x1a2230,
      roughness: 0.62,
      metalness: 0.72,
      bumpMap: bumpTex,
      bumpScale: 0.015,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.92,
      bumpMap: bumpTex,
      bumpScale: 0.01,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.3,
      metalness: 0.85,
      emissive: 0x78350f,
      emissiveIntensity: 0.45,
    });
    const coreGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      metalness: 0.05,
      roughness: 0.08,
      transmission: isSoftwareGl ? 0 : 0.88,
      transparent: true,
      opacity: isSoftwareGl ? 0.55 : 1,
      ior: 1.65,
      thickness: 1.4,
      clearcoat: 1.0,
    });

    // Composite 10-part Central Gameta Reactor Group (pivoted at bottom-center y=0)
    const reactorGroup = new THREE.Group();
    scene.add(reactorGroup);

    // 1. Beveled Plinth Base
    const plinthGeo = new THREE.CylinderGeometry(1.55, 1.85, 0.28, 32);
    const plinthMesh = new THREE.Mesh(plinthGeo, hullMat);
    plinthMesh.position.y = 0.14;
    plinthMesh.castShadow = true;
    plinthMesh.receiveShadow = true;
    reactorGroup.add(plinthMesh);

    // 2. Lathe-turned Stator Pedestal
    const lathePoints = [
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(1.2, 0),
      new THREE.Vector2(1.05, 0.25),
      new THREE.Vector2(0.68, 0.55),
      new THREE.Vector2(0.82, 0.75),
      new THREE.Vector2(0.0, 0.75),
    ];
    const statorGeo = new THREE.LatheGeometry(lathePoints, 32);
    const statorMesh = new THREE.Mesh(statorGeo, trimMat);
    statorMesh.position.y = 0.28;
    statorMesh.castShadow = true;
    reactorGroup.add(statorMesh);

    // 3-6. Four Structural Struts (expandable on explode slider)
    const strutGeo = new THREE.BoxGeometry(0.14, 1.55, 0.22);
    const struts: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      const strut = new THREE.Mesh(strutGeo, hullMat);
      strut.userData.baseRadius = 1.05;
      strut.userData.angle = angle;
      strut.position.set(Math.cos(angle) * 1.05, 1.32, Math.sin(angle) * 1.05);
      strut.rotation.y = -angle;
      strut.castShadow = true;
      reactorGroup.add(strut);
      struts.push(strut);
    }

    // 7-9. Three Nested Precision Gimbal Rings
    const gimbalOuterGeo = new THREE.TorusGeometry(1.28, 0.055, 16, 48);
    const gimbalMidGeo = new THREE.TorusGeometry(0.98, 0.045, 16, 48);
    const gimbalInnerGeo = new THREE.TorusGeometry(0.72, 0.035, 16, 40);

    const gimbalOuter = new THREE.Mesh(gimbalOuterGeo, trimMat);
    gimbalOuter.position.y = 1.68;
    gimbalOuter.castShadow = true;
    reactorGroup.add(gimbalOuter);

    const gimbalMid = new THREE.Mesh(gimbalMidGeo, accentMat);
    gimbalMid.position.y = 1.68;
    gimbalMid.rotation.x = Math.PI / 3;
    reactorGroup.add(gimbalMid);

    const gimbalInner = new THREE.Mesh(gimbalInnerGeo, trimMat);
    gimbalInner.position.y = 1.68;
    gimbalInner.rotation.y = Math.PI / 4;
    reactorGroup.add(gimbalInner);

    // 10. Crystalline Core + Crown Cap
    const coreGeo = new THREE.OctahedronGeometry(0.46, 1);
    const coreMesh = new THREE.Mesh(coreGeo, coreGlassMat);
    coreMesh.position.y = 1.68;
    reactorGroup.add(coreMesh);

    const crownGeo = new THREE.CylinderGeometry(0.48, 0.68, 0.16, 24);
    const crownMesh = new THREE.Mesh(crownGeo, accentMat);
    crownMesh.position.y = 2.85;
    reactorGroup.add(crownMesh);

    // Satellite Nodes (each is a 4-part composite Group + Tube filament + contact shadow)
    const nodeDisplayList = nodesRef.current.slice(0, 8);
    const nodeGroups: THREE.Group[] = [];
    const clickableMeshes: THREE.Object3D[] = [];
    const nodeCollarGeo = new THREE.CylinderGeometry(0.32, 0.4, 0.16, 20);
    const nodeRingGeo = new THREE.TorusGeometry(0.3, 0.04, 12, 28);
    const nodeCoreGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const nodeShadowGeo = new THREE.CircleGeometry(0.55, 24);

    nodeDisplayList.forEach((node, idx) => {
      const angle = (idx / Math.max(1, nodeDisplayList.length)) * Math.PI * 2;
      const radius = 4.35;
      const nx = Math.cos(angle) * radius;
      const nz = Math.sin(angle) * radius;

      const nodeGroup = new THREE.Group();
      nodeGroup.position.set(nx, 0, nz);
      nodeGroup.userData.nodeId = node.id;
      nodeGroup.userData.baseRadius = radius;
      nodeGroup.userData.angle = angle;
      scene.add(nodeGroup);

      const collar = new THREE.Mesh(nodeCollarGeo, hullMat);
      collar.position.y = 0.08;
      collar.castShadow = true;
      nodeGroup.add(collar);

      const ring = new THREE.Mesh(nodeRingGeo, trimMat);
      ring.position.y = 0.72;
      ring.rotation.x = Math.PI / 2.4;
      nodeGroup.add(ring);

      const nodeCoreMat = new THREE.MeshStandardMaterial({
        color: node.id === selectedIdRef.current ? 0xf59e0b : 0x22d3ee,
        emissive: node.id === selectedIdRef.current ? 0xb45309 : 0x0e7490,
        emissiveIntensity: 0.75,
        roughness: 0.18,
        metalness: 0.65,
      });
      const nCore = new THREE.Mesh(nodeCoreGeo, nodeCoreMat);
      nCore.position.y = 0.72;
      nCore.layers.enable(1);
      nCore.userData.nodeId = node.id;
      nodeGroup.add(nCore);
      clickableMeshes.push(nCore);

      const nShadow = new THREE.Mesh(nodeShadowGeo, shadowPlaneMat);
      nShadow.rotation.x = -Math.PI / 2;
      nShadow.position.y = 0.015;
      nodeGroup.add(nShadow);

      // Curved Neural Conduit connecting node to central reactor
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(nx * 0.34, 0.25, nz * 0.34),
        new THREE.Vector3(nx * 0.65, 0.95, nz * 0.65),
        new THREE.Vector3(nx * 0.94, 0.62, nz * 0.94),
      );
      const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.025, 8, false);
      const tubeMesh = new THREE.Mesh(tubeGeo, trimMat);
      scene.add(tubeMesh);

      nodeGroup.userData.coreMesh = nCore;
      nodeGroup.userData.ringMesh = ring;
      nodeGroups.push(nodeGroup);
    });

    // Camera transition state (smooth exponential damping)
    let targetCamPos = new THREE.Vector3(7.5, 5.2, 8.8);
    let targetLookAt = new THREE.Vector3(0, 1.35, 0);
    let camTransitionActive = false;

    controls.addEventListener('start', () => {
      camTransitionActive = false;
    });

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();

    const handlePointerDown = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const hitNodeId = hits[0].object.userData.nodeId as string | undefined;
        if (hitNodeId) {
          onSelectRef.current(hitNodeId);
          void onPingRef.current(hitNodeId);
          requestRender();
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    // Render loop & software-WebGL coalescing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let currentExplode = 0;
    let lastTime = performance.now();

    function applyFinish(preset: FinishPreset) {
      if (preset === 'obsidian') {
        hullMat.color.setHex(0x1a2230);
        trimMat.color.setHex(0xcbd5e1);
        accentMat.color.setHex(0xf59e0b);
      } else if (preset === 'titanium') {
        hullMat.color.setHex(0x475569);
        trimMat.color.setHex(0xf1f5f9);
        accentMat.color.setHex(0x38bdf8);
      } else {
        hullMat.color.setHex(0x271e16);
        trimMat.color.setHex(0xfbbf24);
        accentMat.color.setHex(0xf97316);
      }
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function stepScene(dt: number) {
      applyFinish(finishRef.current);
      currentExplode = THREE.MathUtils.damp(currentExplode, explodeRef.current, 6, dt);

      // Exploded separation on struts & crown & gimbals
      for (const s of struts) {
        const angle = s.userData.angle as number;
        const r = (s.userData.baseRadius as number) + currentExplode * 0.9;
        s.position.set(Math.cos(angle) * r, 1.32 + currentExplode * 0.2, Math.sin(angle) * r);
      }
      gimbalOuter.position.y = 1.68 + currentExplode * 0.35;
      gimbalMid.position.y = 1.68 + currentExplode * 0.2;
      crownMesh.position.y = 2.85 + currentExplode * 0.75;

      // Subtle steady rotation
      gimbalOuter.rotation.y += dt * 0.25;
      gimbalMid.rotation.z += dt * 0.32;
      gimbalInner.rotation.x += dt * 0.4;
      coreMesh.rotation.y -= dt * 0.35;

      for (const ng of nodeGroups) {
        const id = ng.userData.nodeId as string;
        const baseR = ng.userData.baseRadius as number;
        const ang = ng.userData.angle as number;
        const r = baseR + currentExplode * 1.1;
        ng.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);

        const cMesh = ng.userData.coreMesh as THREE.Mesh;
        const rMesh = ng.userData.ringMesh as THREE.Mesh;
        const mat = cMesh.material as THREE.MeshStandardMaterial;
        const isSel = id === selectedIdRef.current;
        mat.color.setHex(isSel ? 0xf59e0b : 0x22d3ee);
        mat.emissive.setHex(isSel ? 0xb45309 : 0x0e7490);
        mat.emissiveIntensity = isSel ? 1.1 : 0.55;
        rMesh.rotation.z += dt * (isSel ? 0.9 : 0.3);
      }

      if (camTransitionActive) {
        const alpha = 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(targetCamPos, alpha);
        controls.target.lerp(targetLookAt, alpha);
        if (
          _vec3A.copy(camera.position).distanceTo(targetCamPos) < 0.03 &&
          _vec3B.copy(controls.target).distanceTo(targetLookAt) < 0.03
        ) {
          camTransitionActive = false;
        }
      }
      controls.update();
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        stepScene(dt);
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty || camTransitionActive || Math.abs(currentExplode - explodeRef.current) > 0.005) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', () => {
      requestRender();
    });

    sceneActionsRef.current = {
      setCameraPreset: (preset: CameraPreset) => {
        if (preset === 'orbital') {
          targetCamPos = new THREE.Vector3(7.5, 5.2, 8.8);
          targetLookAt = new THREE.Vector3(0, 1.35, 0);
        } else if (preset === 'top') {
          targetCamPos = new THREE.Vector3(0.01, 13.5, 2.2);
          targetLookAt = new THREE.Vector3(0, 0.8, 0);
        } else {
          targetCamPos = new THREE.Vector3(3.4, 2.4, 3.8);
          targetLookAt = new THREE.Vector3(0, 1.65, 0);
        }
        camTransitionActive = true;
        requestRender();
      },
      requestRender,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Continuous smooth GPU loop or paced software loop
    let stopped = false;
    function tick() {
      if (stopped) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      stepScene(dt);
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      requestRender();
    } else {
      frameId = requestAnimationFrame(tick);
    }

    const handleResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || window.innerWidth;
      const h = mount.clientHeight || 640;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      stopped = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envTexture.dispose();
      bumpTex.dispose();
      gridTex.dispose();
      shadowTex.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    sceneActionsRef.current?.requestRender();
  }, [explodeFactor, finish, selectedNodeId, nodes]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];

  return (
    <div className="relative w-full h-[calc(100vh-4.5rem)] min-h-[540px] bg-[#0A0D12] overflow-hidden">
      <div
        ref={canvasMountRef}
        data-testid="gameta-3d-canvas"
        className="w-full h-full cursor-grab active:cursor-grabbing"
      />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0A0D12] text-slate-300 text-sm">
          Contexto WebGL suspendido. Restableciendo escena 3D de Gameta...
        </div>
      )}

      {/* Minimal Top-Left Spec Badge */}
      <div className="absolute top-4 left-4 z-10 pointer-events-auto bg-[#0F131B]/90 border border-white/10 rounded-lg px-4 py-2.5">
        <div className="text-sm font-display font-semibold text-slate-100">
          Núcleo Espacial Gameta
        </div>
        {selectedNode && (
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
            <span className="text-amber-400 font-medium">{selectedNode.label}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{selectedNode.model}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{selectedNode.latencyMs} ms</span>
          </div>
        )}
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(920px,94vw)] transition-transform duration-200 ${
          dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-2.25rem)]'
        }`}
      >
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0F131B] border border-b-0 border-white/15 rounded-t-lg text-slate-200 hover:text-amber-400 transition-colors"
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{dockOpen ? 'Ocultar controles' : 'Mostrar controles'}</span>
          </button>
        </div>

        <div className="bg-[#0F131B]/95 border border-white/15 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-4 shadow-2xl">
          {/* Exploded Separation Slider */}
          <label className="flex items-center gap-3 text-xs text-slate-300">
            <span className="whitespace-nowrap">Despiece</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={explodeFactor}
              onChange={(e) => setExplodeFactor(Number(e.target.value))}
              className="w-24 accent-amber-500 cursor-pointer"
            />
            <span className="font-mono tabular-nums w-9 text-right text-slate-400">
              {Math.round(explodeFactor * 100)}%
            </span>
          </label>

          {/* Finish Presets */}
          <div className="flex items-center gap-1 bg-[#161C27] p-1 rounded-lg border border-white/10">
            {(
              [
                { id: 'obsidian', label: 'Obsidiana' },
                { id: 'titanium', label: 'Titanio' },
                { id: 'amber', label: 'Ámbar' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFinish(item.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  finish === item.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Camera Presets */}
          <div className="flex items-center gap-1 bg-[#161C27] p-1 rounded-lg border border-white/10">
            {(
              [
                { id: 'orbital', label: 'Orbital' },
                { id: 'top', label: 'Cenital' },
                { id: 'core', label: 'Núcleo' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => {
                  setCameraPreset(cam.id);
                  sceneActionsRef.current?.setCameraPreset(cam.id);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  cameraPreset === cam.id
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>

          {/* Ping Selected Node via POST /api */}
          {selectedNode && (
            <button
              type="button"
              onClick={() => void onPingNode(selectedNode.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Probar nodo (POST /api)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
