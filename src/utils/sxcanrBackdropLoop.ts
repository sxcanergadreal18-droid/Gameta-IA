export type BackdropPhase =
  | 'scan'
  | 'flash'
  | 'hold'
  | 'dissolve'
  | 'explode'
  | 'embers';

export interface BackdropPhaseState {
  phase: BackdropPhase;
  cycleTime: number;
  /** 0 = top of viewport, 1 = middle of viewport */
  scanProgress: number;
  /** 0..1 intensity of the neon scanline beam */
  scanAlpha: number;
  /** 0..1 intensity of the big central flash */
  flashIntensity: number;
  /** 0..1 reveal progress of the title text */
  textReveal: number;
  /** 0..1 overall opacity of the title text */
  textAlpha: number;
  /** 0..1 progress of dissolving the text into Matrix code rain */
  dissolveProgress: number;
  /** 0..1 intensity of falling code rain streaks */
  rainIntensity: number;
  /** 0..1 remaining strength of platform fire remnants */
  emberFade: number;
}

export const LOOP_DURATION_SEC = 11.6;
export const TITLE_TEXT = 'sxcanr red GIA Dev';

export interface PhaseWindows {
  scanEnd: number;
  flashEnd: number;
  holdEnd: number;
  dissolveEnd: number;
  explodeEnd: number;
}

export const PHASE_WINDOWS: PhaseWindows = {
  scanEnd: 2.2,
  flashEnd: 3.1,
  holdEnd: 4.5,
  dissolveEnd: 6.8,
  explodeEnd: 9.2,
};

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x) * (1 - x);
}

function easeInOutQuad(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - ((-2 * x + 2) * (-2 * x + 2)) / 2;
}

export function computeBackdropPhase(elapsedSec: number): BackdropPhaseState {
  const raw = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const cycleTime = ((raw % LOOP_DURATION_SEC) + LOOP_DURATION_SEC) % LOOP_DURATION_SEC;

  const { scanEnd, flashEnd, holdEnd, dissolveEnd, explodeEnd } = PHASE_WINDOWS;

  if (cycleTime < scanEnd) {
    const p = cycleTime / scanEnd;
    return {
      phase: 'scan',
      cycleTime,
      scanProgress: easeInOutQuad(p),
      scanAlpha: 0.35 + 0.65 * Math.sin(clamp01(p * 1.15) * Math.PI * 0.5),
      flashIntensity: 0,
      textReveal: 0,
      textAlpha: 0,
      dissolveProgress: 0,
      rainIntensity: 0,
      emberFade: 0,
    };
  }

  if (cycleTime < flashEnd) {
    const p = (cycleTime - scanEnd) / (flashEnd - scanEnd);
    const flash = Math.pow(1 - p, 1.8) * Math.min(1, p * 9 + 0.25);
    return {
      phase: 'flash',
      cycleTime,
      scanProgress: 1,
      scanAlpha: clamp01(1 - p * 1.3),
      flashIntensity: clamp01(flash),
      textReveal: easeOutCubic(p),
      textAlpha: clamp01(p * 2.2),
      dissolveProgress: 0,
      rainIntensity: 0,
      emberFade: 0,
    };
  }

  if (cycleTime < holdEnd) {
    const p = (cycleTime - flashEnd) / (holdEnd - flashEnd);
    return {
      phase: 'hold',
      cycleTime,
      scanProgress: 1,
      scanAlpha: 0,
      flashIntensity: clamp01((1 - p) * 0.14),
      textReveal: 1,
      textAlpha: 1,
      dissolveProgress: 0,
      rainIntensity: clamp01(p * 0.25),
      emberFade: 0,
    };
  }

  if (cycleTime < dissolveEnd) {
    const p = (cycleTime - holdEnd) / (dissolveEnd - holdEnd);
    return {
      phase: 'dissolve',
      cycleTime,
      scanProgress: 1,
      scanAlpha: 0,
      flashIntensity: 0,
      textReveal: 1,
      textAlpha: clamp01(1 - p * 1.05),
      dissolveProgress: p,
      rainIntensity: clamp01(0.35 + p * 0.65),
      emberFade: clamp01((p - 0.35) / 0.65) * 0.55,
    };
  }

  if (cycleTime < explodeEnd) {
    const p = (cycleTime - dissolveEnd) / (explodeEnd - dissolveEnd);
    return {
      phase: 'explode',
      cycleTime,
      scanProgress: 1,
      scanAlpha: 0,
      flashIntensity: 0,
      textReveal: 1,
      textAlpha: 0,
      dissolveProgress: 1,
      rainIntensity: clamp01(1 - p * 0.75),
      emberFade: clamp01(0.55 + p * 0.45),
    };
  }

  const p = (cycleTime - explodeEnd) / (LOOP_DURATION_SEC - explodeEnd);
  return {
    phase: 'embers',
    cycleTime,
    scanProgress: 0,
    scanAlpha: 0,
    flashIntensity: 0,
    textReveal: 0,
    textAlpha: 0,
    dissolveProgress: 1,
    rainIntensity: clamp01((1 - p) * 0.22),
    emberFade: clamp01(1 - easeInOutQuad(p)),
  };
}

export interface TileImpactEvent {
  id: number;
  row: number;
  col: number;
  /** Time within the cycle (in seconds) when the falling code hits the tile */
  impactTime: number;
  /** Horizontal normalized anchor (-1..1) matching the dissolving title letters */
  normX: number;
  strength: number;
}

/** Deterministic PRNG (mulberry32) so tests and visuals are reproducible */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createImpactSchedule(
  gridSize: number,
  impactCount: number,
  seed = 18042026,
): TileImpactEvent[] {
  const rng = createSeededRng(seed);
  const events: TileImpactEvent[] = [];
  const startImpact = PHASE_WINDOWS.holdEnd + 0.55;
  const endImpact = PHASE_WINDOWS.explodeEnd - 0.35;
  const span = Math.max(0.5, endImpact - startImpact);

  for (let i = 0; i < impactCount; i++) {
    // Cluster impacts mostly toward the middle/front rows where the name falls
    const colFloat = 0.08 + rng() * 0.84;
    const rowFloat = 0.16 + rng() * 0.76;
    const col = Math.min(gridSize - 1, Math.max(0, Math.floor(colFloat * gridSize)));
    const row = Math.min(gridSize - 1, Math.max(0, Math.floor(rowFloat * gridSize)));
    const normX = (col / Math.max(1, gridSize - 1)) * 2 - 1;
    const waveOffset = (i / Math.max(1, impactCount)) * span * 0.82;
    const jitter = rng() * span * 0.18;
    events.push({
      id: i,
      row,
      col,
      impactTime: Math.min(endImpact, startImpact + waveOffset + jitter),
      normX,
      strength: 0.65 + rng() * 0.55,
    });
  }

  return events.sort((a, b) => a.impactTime - b.impactTime);
}

export function tileIndex(row: number, col: number, gridSize: number): number {
  return row * gridSize + col;
}
