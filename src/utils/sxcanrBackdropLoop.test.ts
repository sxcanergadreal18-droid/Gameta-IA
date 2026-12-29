import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOOP_DURATION_SEC,
  PHASE_WINDOWS,
  TITLE_TEXT,
  computeBackdropPhase,
  createImpactSchedule,
  tileIndex,
} from './sxcanrBackdropLoop';

test('TITLE_TEXT matches the requested neon identity string', () => {
  assert.equal(TITLE_TEXT, 'sxcanr red GIA Dev');
});

test('computeBackdropPhase transitions cleanly through scan, flash, hold, dissolve, explode, embers and loops', () => {
  const s0 = computeBackdropPhase(0);
  assert.equal(s0.phase, 'scan');
  assert.equal(s0.scanProgress, 0);
  assert.equal(s0.textAlpha, 0);

  const sMidScan = computeBackdropPhase(PHASE_WINDOWS.scanEnd * 0.5);
  assert.equal(sMidScan.phase, 'scan');
  assert.ok(sMidScan.scanProgress > 0.4 && sMidScan.scanProgress < 0.6);

  const sFlash = computeBackdropPhase(PHASE_WINDOWS.scanEnd + 0.08);
  assert.equal(sFlash.phase, 'flash');
  assert.ok(sFlash.flashIntensity > 0.4);
  assert.ok(sFlash.textReveal > 0);

  const sHold = computeBackdropPhase(PHASE_WINDOWS.flashEnd + 0.3);
  assert.equal(sHold.phase, 'hold');
  assert.equal(sHold.textAlpha, 1);

  const sDissolve = computeBackdropPhase(PHASE_WINDOWS.holdEnd + 1.0);
  assert.equal(sDissolve.phase, 'dissolve');
  assert.ok(sDissolve.dissolveProgress > 0 && sDissolve.dissolveProgress < 1);
  assert.ok(sDissolve.rainIntensity > 0.4);

  const sExplode = computeBackdropPhase(PHASE_WINDOWS.dissolveEnd + 0.8);
  assert.equal(sExplode.phase, 'explode');
  assert.equal(sExplode.textAlpha, 0);
  assert.ok(sExplode.emberFade > 0.5);

  const sEmbers = computeBackdropPhase(LOOP_DURATION_SEC - 0.15);
  assert.equal(sEmbers.phase, 'embers');
  assert.ok(sEmbers.emberFade < 0.15);

  const sWrapped = computeBackdropPhase(LOOP_DURATION_SEC + 0.01);
  assert.equal(sWrapped.phase, 'scan');
  assert.ok(sWrapped.cycleTime < 0.05);
});

test('createImpactSchedule generates sorted, in-bounds tile impacts within explode window', () => {
  const gridSize = 14;
  const plan = createImpactSchedule(gridSize, 32, 42);
  assert.equal(plan.length, 32);

  for (let i = 0; i < plan.length; i++) {
    const ev = plan[i];
    assert.ok(ev.row >= 0 && ev.row < gridSize);
    assert.ok(ev.col >= 0 && ev.col < gridSize);
    assert.ok(ev.impactTime >= PHASE_WINDOWS.holdEnd);
    assert.ok(ev.impactTime <= PHASE_WINDOWS.explodeEnd);
    assert.ok(ev.strength > 0);
    if (i > 0) {
      assert.ok(ev.impactTime >= plan[i - 1].impactTime);
    }
  }

  assert.equal(tileIndex(2, 3, gridSize), 31);
});
