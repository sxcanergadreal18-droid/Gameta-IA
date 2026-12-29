import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  LOOP_DURATION_SEC,
  TITLE_TEXT,
  computeBackdropPhase,
  createImpactSchedule,
  createSeededRng,
  tileIndex,
} from '../utils/sxcanrBackdropLoop';

const GRID_SIZE = 14;
const TILE_SPACING = 1.12;
const TILE_COUNT = GRID_SIZE * GRID_SIZE;
const FLOOR_Y = -2.35;

const DEBRIS_COUNT = 160;
const EMBER_COUNT = 220;
const RING_POOL_SIZE = 10;
const IMPACT_COUNT = 34;

const MATRIX_GLYPHS = '0123456789ABCDEF<>/{}[]#$%*+=SXCANRGIADEVｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿ';

interface DebrisPiece {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  life: number;
  maxLife: number;
  heat: number;
  resting: boolean;
}

interface EmberParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
  life: number;
  maxLife: number;
  phase: number;
}

interface ShockRing {
  active: boolean;
  mesh: THREE.Mesh;
  age: number;
  duration: number;
  maxScale: number;
}

interface RainDrop {
  xNorm: number;
  y: number;
  targetY: number;
  speed: number;
  length: number;
  active: boolean;
  colSeed: number;
  impactRow: number;
  impactCol: number;
}

interface TitleColumn {
  x: number;
  topY: number;
  bottomY: number;
  delay: number;
  glyphOffset: number;
}

// Pre-allocated scratch helpers outside render loop
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _projVec = new THREE.Vector3();

function createTileGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#060205';
  ctx.fillRect(0, 0, 256, 256);

  // Crisp neon-red outer bevel
  ctx.strokeStyle = 'rgba(255, 24, 58, 0.9)';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 244);

  ctx.strokeStyle = 'rgba(255, 52, 84, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 208, 208);

  // Sharp corner tech ticks
  ctx.fillStyle = 'rgba(255, 60, 88, 0.85)';
  ctx.fillRect(14, 14, 24, 4);
  ctx.fillRect(14, 14, 4, 24);
  ctx.fillRect(218, 14, 24, 4);
  ctx.fillRect(238, 14, 4, 24);
  ctx.fillRect(14, 238, 24, 4);
  ctx.fillRect(14, 218, 4, 24);
  ctx.fillRect(218, 238, 24, 4);
  ctx.fillRect(238, 218, 4, 24);

  // Faint crimson crosshatch center
  ctx.strokeStyle = 'rgba(255, 24, 56, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(128, 30);
  ctx.lineTo(128, 226);
  ctx.moveTo(30, 128);
  ctx.lineTo(226, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFireGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 72, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 225, 110, 1)');
  grad.addColorStop(0.28, 'rgba(255, 110, 16, 0.92)');
  grad.addColorStop(0.62, 'rgba(220, 20, 6, 0.45)');
  grad.addColorStop(1, 'rgba(60, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCompositeCubeCage(
  size: number,
  thickness: number,
  beamMat: THREE.Material,
  cornerMat: THREE.Material,
  panelMat?: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();
  const half = size * 0.5;
  const xGeo = new THREE.BoxGeometry(size, thickness, thickness);
  const yGeo = new THREE.BoxGeometry(thickness, size, thickness);
  const zGeo = new THREE.BoxGeometry(thickness, thickness, size);

  const signs = [-1, 1];
  for (const s1 of signs) {
    for (const s2 of signs) {
      const bx = new THREE.Mesh(xGeo, beamMat);
      bx.position.set(0, s1 * half, s2 * half);
      group.add(bx);

      const by = new THREE.Mesh(yGeo, beamMat);
      by.position.set(s1 * half, 0, s2 * half);
      group.add(by);

      const bz = new THREE.Mesh(zGeo, beamMat);
      bz.position.set(s1 * half, s2 * half, 0);
      group.add(bz);
    }
  }

  // 8 corner bracket nodes (distinct bevel accent scale)
  const cornerGeo = new THREE.OctahedronGeometry(thickness * 2.1, 0);
  for (const sx of signs) {
    for (const sy of signs) {
      for (const sz of signs) {
        const node = new THREE.Mesh(cornerGeo, cornerMat);
        node.position.set(sx * half, sy * half, sz * half);
        group.add(node);
      }
    }
  }

  if (panelMat) {
    const planeGeo = new THREE.PlaneGeometry(size * 0.94, size * 0.94);
    const back = new THREE.Mesh(planeGeo, panelMat);
    back.position.z = -half;
    group.add(back);
  }

  return group;
}

export const SxcanrCubeBackdrop: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const glMountRef = useRef<HTMLDivElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const glMount = glMountRef.current;
    const fxCanvas = fxCanvasRef.current;
    if (!container || !glMount || !fxCanvas) return;

    const fxCanvasEl: HTMLCanvasElement = fxCanvas;
    const rawCtx = fxCanvasEl.getContext('2d');
    if (!rawCtx) return;
    const fxCtx: CanvasRenderingContext2D = rawCtx;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;
    const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(0x050207, 1);

    glMount.innerHTML = '';
    glMount.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('data-testid', 'sxcanr-3d-canvas');

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050207);
    scene.fog = new THREE.FogExp2(0x050207, 0.032);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(50, width / Math.max(1, height), 0.1, 100);
    camera.position.set(0, 2.15, 13.4);
    camera.lookAt(0, -0.35, 0);

    // Dark cyber contrast lighting rig so obsidian tiles keep deep blacks and red rim glow
    const hemiLight = new THREE.HemisphereLight(0x3a1026, 0x160206, 0.36);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xff8899, 0.85);
    keyLight.position.set(6, 10, 9);
    scene.add(keyLight);

    const impactLightLeft = new THREE.PointLight(0xff2a3c, 0, 18, 1.6);
    impactLightLeft.position.set(-2.5, FLOOR_Y + 1.8, 1.5);
    scene.add(impactLightLeft);

    const impactLightRight = new THREE.PointLight(0xff6b1a, 0, 18, 1.6);
    impactLightRight.position.set(2.5, FLOOR_Y + 1.8, 0.5);
    scene.add(impactLightRight);

    const centerFlashLight = new THREE.PointLight(0xff1e42, 0.5, 24, 1.3);
    centerFlashLight.position.set(0, 1.1, 2.5);
    scene.add(centerFlashLight);

    // 3D Rotating Cyber Cubes (outer chamber + middle rotating cube + inner holo cube)
    const outerBeamMat = new THREE.MeshStandardMaterial({
      color: 0x3b0b16,
      emissive: 0xff1635,
      emissiveIntensity: 0.75,
      roughness: 0.28,
      metalness: 0.85,
    });
    const innerBeamMat = new THREE.MeshStandardMaterial({
      color: 0xff1e42,
      emissive: 0xff1e42,
      emissiveIntensity: 1.1,
      roughness: 0.22,
      metalness: 0.6,
      transparent: true,
      opacity: 0.85,
    });
    const cornerMat = new THREE.MeshStandardMaterial({
      color: 0xff8fa3,
      emissive: 0xff2244,
      emissiveIntensity: 1.3,
      roughness: 0.15,
      metalness: 0.9,
    });
    const backPanelMat = new THREE.MeshBasicMaterial({
      color: 0x1a0308,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const outerCube = buildCompositeCubeCage(17.5, 0.08, outerBeamMat, cornerMat, backPanelMat);
    outerCube.position.set(0, 0.7, -5.5);
    scene.add(outerCube);

    const midCube = buildCompositeCubeCage(7.6, 0.065, innerBeamMat, cornerMat);
    midCube.position.set(0, 0.85, -3.8);
    scene.add(midCube);

    const coreCube = buildCompositeCubeCage(3.5, 0.05, innerBeamMat, cornerMat);
    coreCube.position.set(0, 0.95, -2.5);
    scene.add(coreCube);

    // Subtle floating outer wireframe grid cube accents
    const dustCount = 90;
    const dustGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xff3b5c,
      transparent: true,
      opacity: 0.5,
    });
    const dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
    dustMesh.frustumCulled = false;
    const dustData: Array<{ x: number; y: number; z: number; speed: number; phase: number }> = [];
    const rngDust = createSeededRng(7711);
    for (let i = 0; i < dustCount; i++) {
      dustData.push({
        x: (rngDust() - 0.5) * 20,
        y: FLOOR_Y + 0.8 + rngDust() * 11,
        z: -12 + rngDust() * 14,
        speed: 0.25 + rngDust() * 0.55,
        phase: rngDust() * Math.PI * 2,
      });
    }
    scene.add(dustMesh);

    // 3D Square-Tile Platform (14x14 InstancedMesh)
    const tileTex = createTileGridTexture();
    tileTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const subFloorSize = GRID_SIZE * TILE_SPACING + 0.8;
    const subFloorGeo = new THREE.PlaneGeometry(subFloorSize, subFloorSize);
    const subFloorMat = new THREE.MeshBasicMaterial({
      color: 0x8f0a24,
      transparent: true,
      opacity: 0.94,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    });
    const subFloor = new THREE.Mesh(subFloorGeo, subFloorMat);
    subFloor.rotation.x = -Math.PI / 2;
    subFloor.position.set(0, FLOOR_Y - 0.14, -1.2);
    scene.add(subFloor);

    const tileGeo = new THREE.BoxGeometry(TILE_SPACING * 0.92, 0.24, TILE_SPACING * 0.92);
    const tileMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tileTex,
      roughness: 0.56,
      metalness: 0.35,
      emissive: 0x32040c,
      emissiveIntensity: 0.62,
    });
    const tilesMesh = new THREE.InstancedMesh(tileGeo, tileMat, TILE_COUNT);
    tilesMesh.frustumCulled = false;
    tilesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(tilesMesh);

    const tileHeat = new Float32Array(TILE_COUNT);
    const tileOffsetY = new Float32Array(TILE_COUNT);
    const tileVelY = new Float32Array(TILE_COUNT);

    function tileWorldPosition(row: number, col: number, out: THREE.Vector3): THREE.Vector3 {
      const half = (GRID_SIZE - 1) * 0.5;
      out.set(
        (col - half) * TILE_SPACING,
        FLOOR_Y,
        (row - half) * TILE_SPACING - 1.2,
      );
      return out;
    }

    // Initialize tile colors
    for (let i = 0; i < TILE_COUNT; i++) {
      _color.setHex(0x281018);
      tilesMesh.setColorAt(i, _color);
    }
    if (tilesMesh.instanceColor) tilesMesh.instanceColor.needsUpdate = true;

    // 3D Shockwave Rings Pool
    const shockRings: ShockRing[] = [];
    const ringGeo = new THREE.RingGeometry(0.32, 0.48, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const fireTex = createFireGlowTexture();

    for (let i = 0; i < RING_POOL_SIZE; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0xff2a14,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(ringGeo, rMat);
      mesh.visible = false;
      scene.add(mesh);
      shockRings.push({ active: false, mesh, age: 0, duration: 0.75, maxScale: 3.4 });
    }

    // 3D Explosion Debris / Lingering Burning Coal Chunks Pool
    const debrisGeo = new THREE.BoxGeometry(0.13, 0.13, 0.13);
    const debrisMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      toneMapped: false,
    });
    const debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, DEBRIS_COUNT);
    debrisMesh.frustumCulled = false;
    debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(debrisMesh);

    const debrisPool: DebrisPiece[] = Array.from({ length: DEBRIS_COUNT }, () => ({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      rotVel: new THREE.Vector3(),
      scale: 0,
      life: 0,
      maxLife: 1,
      heat: 0,
      resting: false,
    }));

    // 3D Soft Additive Flame / Ember Glow Sprites Pool (billboarded planes)
    const emberGeo = new THREE.PlaneGeometry(0.54, 0.54);
    const emberMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: fireTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const emberMesh = new THREE.InstancedMesh(emberGeo, emberMat, EMBER_COUNT);
    emberMesh.frustumCulled = false;
    emberMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(emberMesh);

    const emberPool: EmberParticle[] = Array.from({ length: EMBER_COUNT }, () => ({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      scale: 0,
      life: 0,
      maxLife: 1,
      phase: 0,
    }));

    for (let i = 0; i < DEBRIS_COUNT; i++) {
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      debrisMesh.setMatrixAt(i, _dummy.matrix);
      _color.setHex(0xff4d1a);
      debrisMesh.setColorAt(i, _color);
    }
    debrisMesh.instanceMatrix.needsUpdate = true;
    if (debrisMesh.instanceColor) debrisMesh.instanceColor.needsUpdate = true;

    for (let i = 0; i < EMBER_COUNT; i++) {
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      emberMesh.setMatrixAt(i, _dummy.matrix);
      _color.setHex(0xff9b26);
      emberMesh.setColorAt(i, _color);
    }
    emberMesh.instanceMatrix.needsUpdate = true;
    if (emberMesh.instanceColor) emberMesh.instanceColor.needsUpdate = true;

    // Impact schedule & spawning logic
    const impacts = createImpactSchedule(GRID_SIZE, IMPACT_COUNT, 20261229);
    const triggeredImpacts = new Set<number>();
    const fxRng = createSeededRng(90421);

    let debrisCursor = 0;
    let emberCursor = 0;
    let ringCursor = 0;
    let activeImpactGlow = 0;
    let screenShake = 0;

    function spawnExplosionAt(row: number, col: number, strength: number) {
      const origin = tileWorldPosition(row, col, new THREE.Vector3());
      const idx = tileIndex(row, col, GRID_SIZE);

      tileHeat[idx] = Math.min(1, tileHeat[idx] + 0.95 * strength);
      tileVelY[idx] -= 3.2 * strength;
      activeImpactGlow = Math.min(1.6, activeImpactGlow + 0.55 * strength);
      screenShake = Math.min(0.28, screenShake + 0.08 * strength);

      // Heat neighbor tiles subtly
      const neighbors = [
        [row - 1, col],
        [row + 1, col],
        [row, col - 1],
        [row, col + 1],
      ];
      for (const [nr, nc] of neighbors) {
        if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE) {
          const nIdx = tileIndex(nr, nc, GRID_SIZE);
          tileHeat[nIdx] = Math.min(1, tileHeat[nIdx] + 0.42 * strength);
          tileVelY[nIdx] -= 1.2 * strength;
        }
      }

      // Move impact point lights alternately to illuminate the blast
      if (ringCursor % 2 === 0) {
        impactLightLeft.position.set(origin.x, FLOOR_Y + 1.5, origin.z);
        impactLightLeft.intensity = 10 * strength;
      } else {
        impactLightRight.position.set(origin.x, FLOOR_Y + 1.5, origin.z);
        impactLightRight.intensity = 10 * strength;
      }

      // Shockwave ring
      const ring = shockRings[ringCursor % shockRings.length];
      ringCursor++;
      ring.active = true;
      ring.age = 0;
      ring.duration = 0.65 + fxRng() * 0.25;
      ring.maxScale = 2.4 + strength * 1.9;
      ring.mesh.position.set(origin.x, FLOOR_Y + 0.145, origin.z);
      ring.mesh.scale.setScalar(0.2);
      ring.mesh.visible = true;

      // Spawn burning fire chunks that explode up and land as glowing pieces of fire
      const chunkCount = Math.floor(6 + strength * 6);
      for (let i = 0; i < chunkCount; i++) {
        const d = debrisPool[debrisCursor % DEBRIS_COUNT];
        debrisCursor++;
        d.active = true;
        d.resting = false;
        d.pos.set(
          origin.x + (fxRng() - 0.5) * 0.5,
          FLOOR_Y + 0.22,
          origin.z + (fxRng() - 0.5) * 0.5,
        );
        const angle = fxRng() * Math.PI * 2;
        const speed = 1.4 + fxRng() * 3.4 * strength;
        d.vel.set(
          Math.cos(angle) * speed,
          2.6 + fxRng() * 4.2 * strength,
          Math.sin(angle) * speed,
        );
        d.rot.set(fxRng() * 3, fxRng() * 3, fxRng() * 3);
        d.rotVel.set((fxRng() - 0.5) * 9, (fxRng() - 0.5) * 9, (fxRng() - 0.5) * 9);
        d.scale = 0.55 + fxRng() * 1.15;
        d.life = 0;
        d.maxLife = 2.6 + fxRng() * 1.9;
        d.heat = 1;
      }

      // Spawn rising flame sparks
      const sparkCount = Math.floor(8 + strength * 8);
      for (let i = 0; i < sparkCount; i++) {
        const em = emberPool[emberCursor % EMBER_COUNT];
        emberCursor++;
        em.active = true;
        em.pos.set(
          origin.x + (fxRng() - 0.5) * 0.75,
          FLOOR_Y + 0.16 + fxRng() * 0.25,
          origin.z + (fxRng() - 0.5) * 0.75,
        );
        em.vel.set(
          (fxRng() - 0.5) * 1.8,
          1.4 + fxRng() * 3.8 * strength,
          (fxRng() - 0.5) * 1.8,
        );
        em.scale = 0.65 + fxRng() * 1.3;
        em.life = 0;
        em.maxLife = 0.8 + fxRng() * 1.15;
        em.phase = fxRng() * Math.PI * 2;
      }
    }

    // Offscreen title sampling for accurate Matrix dissolve columns
    let titleColumns: TitleColumn[] = [];
    let titleFontSize = 68;
    let titleCenterY = height * 0.44;
    let titleWidth = 600;
    let titleLeft = (width - titleWidth) * 0.5;

    function rebuildTitleMetrics() {
      fxCanvasEl.width = Math.round(width * dpr);
      fxCanvasEl.height = Math.round(height * dpr);
      fxCanvasEl.style.width = `${width}px`;
      fxCanvasEl.style.height = `${height}px`;
      fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      titleCenterY = width >= 1024 ? height * 0.56 : height * 0.48;
      titleFontSize = Math.max(30, Math.min(86, Math.floor(width * 0.072)));
      fxCtx.font = `800 ${titleFontSize}px "Outfit", system-ui, sans-serif`;
      titleWidth = Math.min(width * 0.9, fxCtx.measureText(TITLE_TEXT).width);
      titleLeft = (width - titleWidth) * 0.5;

      const step = width < 640 ? 11 : 14;
      const cols: TitleColumn[] = [];
      const colRng = createSeededRng(1138);
      const count = Math.max(12, Math.floor(titleWidth / step));
      for (let i = 0; i < count; i++) {
        const x = titleLeft + (i / Math.max(1, count - 1)) * titleWidth;
        cols.push({
          x,
          topY: titleCenterY - titleFontSize * 0.55,
          bottomY: titleCenterY + titleFontSize * 0.45,
          delay: colRng() * 0.58,
          glyphOffset: Math.floor(colRng() * MATRIX_GLYPHS.length),
        });
      }
      titleColumns = cols;
    }

    rebuildTitleMetrics();

    // Falling rain drops synchronized with dissolving columns
    const rainDrops: RainDrop[] = [];
    for (let i = 0; i < IMPACT_COUNT; i++) {
      const ev = impacts[i];
      rainDrops.push({
        xNorm: ev.normX,
        y: 0,
        targetY: height * 0.8,
        speed: 0,
        length: 120 + fxRng() * 110,
        active: false,
        colSeed: Math.floor(fxRng() * MATRIX_GLYPHS.length),
        impactRow: ev.row,
        impactCol: ev.col,
      });
    }

    function draw2DOverlay(
      phaseState: ReturnType<typeof computeBackdropPhase>,
      elapsedSec: number,
    ) {
      fxCtx.clearRect(0, 0, width, height);

      const scanY = phaseState.scanProgress * titleCenterY;

      // 1. Vivid neon-red laser scanline sweeping from top to center
      if (phaseState.phase === 'scan' && phaseState.scanAlpha > 0.01) {
        const trailH = Math.min(320, scanY + 40);
        const trailGrad = fxCtx.createLinearGradient(0, scanY - trailH, 0, scanY + 26);
        trailGrad.addColorStop(0, 'rgba(255, 16, 48, 0)');
        trailGrad.addColorStop(0.65, `rgba(255, 16, 48, ${0.18 * phaseState.scanAlpha})`);
        trailGrad.addColorStop(0.92, `rgba(255, 28, 62, ${0.56 * phaseState.scanAlpha})`);
        trailGrad.addColorStop(1, 'rgba(255, 16, 48, 0)');
        fxCtx.fillStyle = trailGrad;
        fxCtx.fillRect(0, scanY - trailH, width, trailH + 26);

        // Scanline beam core (wide neon bloom + hot crisp core)
        fxCtx.save();
        fxCtx.shadowColor = '#ff0d32';
        fxCtx.shadowBlur = 32;
        fxCtx.fillStyle = `rgba(255, 20, 52, ${0.98 * phaseState.scanAlpha})`;
        fxCtx.fillRect(0, scanY - 5, width, 10);

        fxCtx.shadowBlur = 14;
        fxCtx.fillStyle = `rgba(255, 232, 238, ${phaseState.scanAlpha})`;
        fxCtx.fillRect(0, scanY - 1.5, width, 3);
        fxCtx.restore();

        // Lateral scan ticks
        fxCtx.fillStyle = `rgba(255, 84, 112, ${0.88 * phaseState.scanAlpha})`;
        const tickCount = width < 640 ? 6 : 12;
        for (let i = 1; i < tickCount; i++) {
          const tx = (i / tickCount) * width;
          fxCtx.fillRect(tx - 1, scanY - 16, 2, 32);
        }
      }

      // 2. Big Flash when scanline reaches the middle of the screen
      if (phaseState.flashIntensity > 0.01) {
        const fi = phaseState.flashIntensity;
        const maxR = Math.max(width, height) * 0.65;
        const flashGrad = fxCtx.createRadialGradient(
          width * 0.5,
          titleCenterY,
          8,
          width * 0.5,
          titleCenterY,
          maxR,
        );
        flashGrad.addColorStop(0, `rgba(255, 245, 248, ${0.95 * fi})`);
        flashGrad.addColorStop(0.18, `rgba(255, 45, 78, ${0.85 * fi})`);
        flashGrad.addColorStop(0.45, `rgba(210, 12, 48, ${0.38 * fi})`);
        flashGrad.addColorStop(1, 'rgba(20, 0, 10, 0)');
        fxCtx.fillStyle = flashGrad;
        fxCtx.fillRect(0, 0, width, height);

        // Anamorphic horizontal streak
        const streakH = 4 + fi * 48;
        const streakGrad = fxCtx.createLinearGradient(0, titleCenterY - streakH, 0, titleCenterY + streakH);
        streakGrad.addColorStop(0, 'rgba(255, 40, 70, 0)');
        streakGrad.addColorStop(0.5, `rgba(255, 235, 240, ${0.9 * fi})`);
        streakGrad.addColorStop(1, 'rgba(255, 40, 70, 0)');
        fxCtx.fillStyle = streakGrad;
        fxCtx.fillRect(0, titleCenterY - streakH, width, streakH * 2);

        // Expanding shock circle
        const ringP = 1 - fi;
        fxCtx.strokeStyle = `rgba(255, 110, 130, ${0.75 * fi})`;
        fxCtx.lineWidth = 2 + fi * 5;
        fxCtx.beginPath();
        fxCtx.arc(width * 0.5, titleCenterY, 45 + ringP * maxR * 0.6, 0, Math.PI * 2);
        fxCtx.stroke();
      }

      // 3. Title "sxcanr red GIA Dev" reveal, hold, and dissolve clip
      if (phaseState.textAlpha > 0.01) {
        fxCtx.save();
        const alpha = phaseState.textAlpha;
        fxCtx.font = `800 ${titleFontSize}px "Outfit", system-ui, sans-serif`;
        fxCtx.textAlign = 'center';
        fxCtx.textBaseline = 'middle';

        // Reveal clip from center outward during flash
        const halfReveal = titleWidth * 0.62 * phaseState.textReveal;
        fxCtx.beginPath();
        const erodeY =
          phaseState.phase === 'dissolve'
            ? titleCenterY + titleFontSize * 0.65 - phaseState.dissolveProgress * titleFontSize * 1.45
            : titleCenterY + titleFontSize * 0.9;
        fxCtx.rect(
          width * 0.5 - halfReveal - 20,
          titleCenterY - titleFontSize * 0.9,
          halfReveal * 2 + 40,
          Math.max(0, erodeY - (titleCenterY - titleFontSize * 0.9)),
        );
        fxCtx.clip();

        // Chromatic echo during flash
        if (phaseState.flashIntensity > 0.15) {
          const shift = phaseState.flashIntensity * 8;
          fxCtx.fillStyle = `rgba(255, 15, 55, ${0.65 * alpha})`;
          fxCtx.fillText(TITLE_TEXT, width * 0.5 - shift, titleCenterY);
          fxCtx.fillStyle = `rgba(0, 220, 255, ${0.42 * alpha})`;
          fxCtx.fillText(TITLE_TEXT, width * 0.5 + shift, titleCenterY);
        }

        // Subtle dark outer contrast band so title reads fiercely over bright cube edges
        fxCtx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        fxCtx.shadowBlur = 22;
        fxCtx.lineWidth = 7;
        fxCtx.strokeStyle = `rgba(18, 2, 8, ${0.72 * alpha})`;
        fxCtx.strokeText(TITLE_TEXT, width * 0.5, titleCenterY);

        // Outer neon red glow + bright molten core
        fxCtx.shadowColor = '#ff1436';
        fxCtx.shadowBlur = 38;
        fxCtx.lineWidth = 3.5;
        fxCtx.strokeStyle = `rgba(255, 32, 68, ${0.98 * alpha})`;
        fxCtx.strokeText(TITLE_TEXT, width * 0.5, titleCenterY);

        const textGrad = fxCtx.createLinearGradient(
          0,
          titleCenterY - titleFontSize * 0.5,
          0,
          titleCenterY + titleFontSize * 0.5,
        );
        textGrad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        textGrad.addColorStop(0.5, `rgba(255, 92, 118, ${alpha})`);
        textGrad.addColorStop(1, `rgba(255, 16, 52, ${alpha})`);
        fxCtx.fillStyle = textGrad;
        fxCtx.fillText(TITLE_TEXT, width * 0.5, titleCenterY);
        fxCtx.restore();
      }

      // 4. Matrix Code Rain dissolving directly off the letters down to the 3D tiles
      if (phaseState.rainIntensity > 0.02) {
        const fontSize = width < 640 ? 11 : 14;
        fxCtx.font = `700 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
        fxCtx.textAlign = 'center';
        fxCtx.textBaseline = 'top';

        const floorBandY = height * 0.82;
        const dropTravel = Math.max(120, floorBandY - titleCenterY);

        for (let i = 0; i < titleColumns.length; i++) {
          const col = titleColumns[i];
          const localP =
            phaseState.phase === 'dissolve'
              ? Math.max(0, (phaseState.dissolveProgress - col.delay * 0.65) / (1 - col.delay * 0.35))
              : 1;
          if (localP <= 0) continue;

          const headY =
            phaseState.phase === 'dissolve'
              ? col.bottomY + localP * dropTravel * 1.15
              : col.bottomY + ((elapsedSec * 290 + col.glyphOffset * 37) % (dropTravel * 1.15));

          const trailLen = 8 + (i % 6);
          for (let g = 0; g < trailLen; g++) {
            const gy = headY - g * fontSize * 1.18;
            if (gy < col.topY || gy > height) continue;
            const fade = (1 - g / trailLen) * phaseState.rainIntensity;
            const chIdx =
              Math.floor(col.glyphOffset + g * 3 + elapsedSec * 12 + i) % MATRIX_GLYPHS.length;
            const ch = MATRIX_GLYPHS[chIdx];
            if (g === 0) {
              fxCtx.fillStyle = `rgba(255, 240, 242, ${Math.min(1, fade * 1.25)})`;
            } else if (g <= 2) {
              fxCtx.fillStyle = `rgba(255, 62, 86, ${fade})`;
            } else {
              fxCtx.fillStyle = `rgba(220, 12, 42, ${fade * 0.72})`;
            }
            fxCtx.fillText(ch, col.x, gy);
          }
        }

        // Targeted bright impact streaks hitting exact projected 3D floor tiles
        for (let i = 0; i < impacts.length; i++) {
          const ev = impacts[i];
          const timeToHit = ev.impactTime - phaseState.cycleTime;
          if (timeToHit > 0 && timeToHit < 0.72) {
            const p = 1 - timeToHit / 0.72;
            tileWorldPosition(ev.row, ev.col, _projVec);
            _projVec.project(camera);
            const sx = (_projVec.x * 0.5 + 0.5) * width;
            const sy = (-_projVec.y * 0.5 + 0.5) * height;
            const startY = titleCenterY + (ev.normX * 0.1) * 18;
            const curY = startY + (sy - startY) * p * p;

            const grad = fxCtx.createLinearGradient(sx, Math.max(startY, curY - 125), sx, curY);
            grad.addColorStop(0, 'rgba(255, 20, 50, 0)');
            grad.addColorStop(0.75, 'rgba(255, 55, 70, 0.85)');
            grad.addColorStop(1, 'rgba(255, 245, 220, 1)');
            fxCtx.strokeStyle = grad;
            fxCtx.lineWidth = 2.5;
            fxCtx.beginPath();
            fxCtx.moveTo(sx, Math.max(startY, curY - 125));
            fxCtx.lineTo(sx, curY);
            fxCtx.stroke();

            fxCtx.fillStyle = '#fff5e6';
            fxCtx.beginPath();
            fxCtx.arc(sx, curY, 3.2, 0, Math.PI * 2);
            fxCtx.fill();
          }
        }
      }
    }

    // Main simulation loop
    let frameId = 0;
    let stopped = false;
    let prevCycleTime = -1;
    let startTime = performance.now();
    let lastFrameTime = startTime;
    let lastPhaseAttr = '';

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (stopped) {
          if (sync) gl.deleteSync(sync);
          return;
        }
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

    function stepSimulation(elapsedSec: number, dt: number) {
      const state = computeBackdropPhase(elapsedSec);
      if (container && state.phase !== lastPhaseAttr) {
        lastPhaseAttr = state.phase;
        container.setAttribute('data-phase', state.phase);
      }

      // Reset triggered impact set whenever loop wraps back to start
      if (prevCycleTime > state.cycleTime) {
        triggeredImpacts.clear();
      }
      prevCycleTime = state.cycleTime;

      // Trigger scheduled explosions right when code streaks hit the 3D tiles
      for (let i = 0; i < impacts.length; i++) {
        const ev = impacts[i];
        if (!triggeredImpacts.has(ev.id) && state.cycleTime >= ev.impactTime) {
          triggeredImpacts.add(ev.id);
          spawnExplosionAt(ev.row, ev.col, ev.strength);
        }
      }

      // Rotate 3D cube architecture smoothly
      outerCube.rotation.y = Math.sin(elapsedSec * 0.14) * 0.28;
      outerCube.rotation.x = Math.cos(elapsedSec * 0.11) * 0.08 + 0.08;

      midCube.rotation.y = -elapsedSec * 0.22;
      midCube.rotation.x = Math.sin(elapsedSec * 0.19) * 0.26;

      coreCube.rotation.y = elapsedSec * 0.48;
      coreCube.rotation.z = elapsedSec * 0.31;

      const cubePulse =
        state.phase === 'flash'
          ? 1 + state.flashIntensity * 0.45
          : state.phase === 'hold'
            ? 1.08
            : state.phase === 'dissolve'
              ? 1.08 - state.dissolveProgress * 0.18
              : 0.92;
      coreCube.scale.setScalar(cubePulse);
      innerBeamMat.emissiveIntensity =
        0.75 + state.flashIntensity * 2.4 + (state.phase === 'scan' ? state.scanAlpha * 0.6 : 0);
      centerFlashLight.intensity = 0.6 + state.flashIntensity * 14;

      // Decay lights & shake
      activeImpactGlow = Math.max(0, activeImpactGlow - dt * 1.4);
      screenShake = Math.max(0, screenShake - dt * 0.9);
      impactLightLeft.intensity = Math.max(0, impactLightLeft.intensity - dt * 14);
      impactLightRight.intensity = Math.max(0, impactLightRight.intensity - dt * 14);

      camera.position.set(
        Math.sin(elapsedSec * 0.18) * 0.45 + (Math.random() - 0.5) * screenShake,
        2.15 + Math.cos(elapsedSec * 0.22) * 0.12 + (Math.random() - 0.5) * screenShake * 0.7,
        13.4,
      );
      camera.lookAt(0, -0.35, 0);

      // Floating 3D micro-cubes
      for (let i = 0; i < dustCount; i++) {
        const d = dustData[i];
        const y = FLOOR_Y + 0.8 + (((d.y - FLOOR_Y + elapsedSec * d.speed) % 11) + 11) % 11;
        _dummy.position.set(d.x, y, d.z);
        _dummy.rotation.set(elapsedSec * 0.6 + d.phase, elapsedSec * 0.4 + d.phase, 0);
        _dummy.scale.setScalar(0.7 + Math.sin(elapsedSec * 2 + d.phase) * 0.3);
        _dummy.updateMatrix();
        dustMesh.setMatrixAt(i, _dummy.matrix);
      }
      dustMesh.instanceMatrix.needsUpdate = true;

      // Update 3D square tile platform (heat glow, spring bounce, resting fire embers)
      const heatDecay = state.phase === 'embers' ? dt * 0.62 : dt * 0.36;
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const i = tileIndex(r, c, GRID_SIZE);
          // Spring back to level
          const force = -tileOffsetY[i] * 38;
          tileVelY[i] = (tileVelY[i] + force * dt) * Math.exp(-5.5 * dt);
          tileOffsetY[i] += tileVelY[i] * dt;
          if (Math.abs(tileOffsetY[i]) < 0.002 && Math.abs(tileVelY[i]) < 0.002) {
            tileOffsetY[i] = 0;
          }

          tileHeat[i] = Math.max(0, tileHeat[i] - heatDecay);
          const h = tileHeat[i];

          // Emit lingering flames from hot tiles so fire visibly burns before disappearing
          if (h > 0.14 && fxRng() < h * dt * 3.8) {
            const em = emberPool[emberCursor % EMBER_COUNT];
            emberCursor++;
            const wp = tileWorldPosition(r, c, _projVec);
            em.active = true;
            em.pos.set(
              wp.x + (fxRng() - 0.5) * 0.72,
              FLOOR_Y + 0.16,
              wp.z + (fxRng() - 0.5) * 0.72,
            );
            em.vel.set((fxRng() - 0.5) * 0.45, 0.8 + fxRng() * 2.1, (fxRng() - 0.5) * 0.45);
            em.scale = 0.55 + h * 1.1;
            em.life = 0;
            em.maxLife = 0.65 + fxRng() * 0.75;
            em.phase = fxRng() * Math.PI * 2;
          }

          const wp = tileWorldPosition(r, c, _projVec);
          _dummy.position.set(wp.x, FLOOR_Y + tileOffsetY[i], wp.z);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(1, 1 + h * 0.45, 1);
          _dummy.updateMatrix();
          tilesMesh.setMatrixAt(i, _dummy.matrix);

          // Blend tile color from dark obsidian -> crimson -> molten fire red-orange
          const waveGlow = 0.04 * Math.sin(elapsedSec * 1.6 + r * 0.45 + c * 0.35);
          if (h < 0.02) {
            _color.setRGB(0.08 + Math.max(0, waveGlow * 1.4), 0.025, 0.045);
          } else if (h < 0.55) {
            const t = h / 0.55;
            _color.setRGB(0.16 + t * 0.84, 0.03 + t * 0.14, 0.04 * (1 - t * 0.8));
          } else {
            const t = (h - 0.55) / 0.45;
            _color.setRGB(1.0, 0.17 + t * 0.45, 0.02 + t * 0.08);
          }
          tilesMesh.setColorAt(i, _color);
        }
      }
      tilesMesh.instanceMatrix.needsUpdate = true;
      if (tilesMesh.instanceColor) tilesMesh.instanceColor.needsUpdate = true;

      // Update Shockwave Rings
      for (const ring of shockRings) {
        if (!ring.active) continue;
        ring.age += dt;
        const p = ring.age / ring.duration;
        if (p >= 1) {
          ring.active = false;
          ring.mesh.visible = false;
          continue;
        }
        ring.mesh.scale.setScalar(0.25 + p * ring.maxScale);
        (ring.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
      }

      // Update Explosion Debris / Lingering Fire Chunks
      for (let i = 0; i < DEBRIS_COUNT; i++) {
        const d = debrisPool[i];
        if (!d.active) continue;
        d.life += dt;
        if (d.life >= d.maxLife) {
          d.active = false;
          _dummy.position.set(0, -100, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          debrisMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }

        const lifeRatio = d.life / d.maxLife;
        if (!d.resting) {
          d.vel.y -= 11.5 * dt;
          d.pos.addScaledVector(d.vel, dt);
          d.rot.x += d.rotVel.x * dt;
          d.rot.y += d.rotVel.y * dt;
          d.rot.z += d.rotVel.z * dt;

          const floorRestY = FLOOR_Y + 0.14 + d.scale * 0.08;
          if (d.pos.y <= floorRestY) {
            d.pos.y = floorRestY;
            if (Math.abs(d.vel.y) > 1.2) {
              d.vel.y *= -0.42;
              d.vel.x *= 0.65;
              d.vel.z *= 0.65;
            } else {
              d.vel.set(0, 0, 0);
              d.resting = true;
            }
          }
        }

        // Flickering fire shrink until disappearing
        const flicker = 0.82 + 0.28 * Math.sin(elapsedSec * 22 + i * 2.1);
        const fadeOut = lifeRatio > 0.55 ? 1 - (lifeRatio - 0.55) / 0.45 : 1;
        const currentScale = Math.max(0.001, d.scale * fadeOut * flicker);

        _dummy.position.copy(d.pos);
        _dummy.rotation.copy(d.rot);
        _dummy.scale.setScalar(currentScale);
        _dummy.updateMatrix();
        debrisMesh.setMatrixAt(i, _dummy.matrix);

        // Vivid molten orange -> crimson -> glowing ember coal (toneMapped: false)
        if (lifeRatio < 0.22) {
          _color.setRGB(1.0, 0.58 - lifeRatio * 1.2, 0.06);
        } else if (lifeRatio < 0.62) {
          const t = (lifeRatio - 0.22) / 0.4;
          _color.setRGB(1.0, 0.32 - t * 0.24, 0.01);
        } else {
          const t = (lifeRatio - 0.62) / 0.38;
          _color.setRGB(0.95 - t * 0.7, 0.08 * (1 - t), 0.0);
        }
        debrisMesh.setColorAt(i, _color);
      }
      debrisMesh.instanceMatrix.needsUpdate = true;
      if (debrisMesh.instanceColor) debrisMesh.instanceColor.needsUpdate = true;

      // Update Rising Soft Flame / Ember Sprites (billboarded toward camera)
      for (let i = 0; i < EMBER_COUNT; i++) {
        const em = emberPool[i];
        if (!em.active) continue;
        em.life += dt;
        if (em.life >= em.maxLife) {
          em.active = false;
          _dummy.position.set(0, -100, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          emberMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        const p = em.life / em.maxLife;
        em.pos.x += (em.vel.x + Math.sin(elapsedSec * 7 + em.phase) * 0.4) * dt;
        em.pos.y += em.vel.y * dt;
        em.pos.z += em.vel.z * dt;

        const flicker = 0.86 + 0.2 * Math.sin(elapsedSec * 20 + em.phase);
        const sc = Math.max(0.001, em.scale * (1 - p * 0.82) * flicker);
        _dummy.position.copy(em.pos);
        _dummy.quaternion.copy(camera.quaternion);
        _dummy.scale.set(sc * 0.85, sc * 1.25, sc);
        _dummy.updateMatrix();
        emberMesh.setMatrixAt(i, _dummy.matrix);

        _color.setRGB(1.0 * (1 - p * 0.35), Math.max(0.03, 0.42 * (1 - p * 0.92)), 0.01);
        emberMesh.setColorAt(i, _color);
      }
      emberMesh.instanceMatrix.needsUpdate = true;
      if (emberMesh.instanceColor) emberMesh.instanceColor.needsUpdate = true;

      // Sync 2D laser scanline, flash, title, and Matrix code rain
      draw2DOverlay(state, elapsedSec);
    }

    function tick() {
      if (stopped) return;
      const now = performance.now();
      const elapsedSec = (now - startTime) / 1000;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      stepSimulation(elapsedSec, dt);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    const handleResize = () => {
      if (!container) return;
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || window.innerHeight;
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      rebuildTitleMetrics();
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Start immediately on frame 0
    stepSimulation(0, 0.016);
    renderer.render(scene, camera);
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      stopped = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      envTexture.dispose();
      tileTex.dispose();
      fireTex.dispose();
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

  return (
    <div
      ref={containerRef}
      data-testid="sxcanr-backdrop"
      data-loop-duration={LOOP_DURATION_SEC}
      data-phase="scan"
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#050207]"
    >
      <div ref={glMountRef} className="absolute inset-0 w-full h-full" />
      <canvas
        ref={fxCanvasRef}
        data-testid="sxcanr-fx-canvas"
        className="absolute inset-0 w-full h-full"
      />
    </div>
  );
};
