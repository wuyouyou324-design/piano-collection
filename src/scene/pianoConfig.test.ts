import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_LIMITS,
  CAMERA_PRESETS,
  createInitialShowcaseState,
  dampValue,
  formatLoadErrorMessage,
  handleResetView,
  handleSelectPreset,
  handleToggleAutoRotate,
  handleToggleControls,
  handleUserInteractionStart,
  vec3Distance,
} from './pianoConfig';

test('initial showcase state starts on hero view with idle auto-rotate enabled', () => {
  const state = createInitialShowcaseState();
  assert.equal(state.activePreset, 'hero');
  assert.equal(state.autoRotate, true);
  assert.equal(state.userHasInteracted, false);
  assert.equal(state.controlsExpanded, true);
  assert.equal(state.transitionNonce, 0);
});

test('user interaction immediately stops idle auto-rotation and marks interaction', () => {
  const initial = createInitialShowcaseState();
  const afterDrag = handleUserInteractionStart(initial);
  assert.equal(afterDrag.autoRotate, false);
  assert.equal(afterDrag.userHasInteracted, true);

  // Calling again is idempotent (same reference)
  assert.equal(handleUserInteractionStart(afterDrag), afterDrag);
});

test('reset view restores hero preset and bumps transitionNonce without losing control state', () => {
  const s1 = handleSelectPreset(createInitialShowcaseState(), 'harp');
  assert.equal(s1.activePreset, 'harp');
  assert.equal(s1.autoRotate, false);
  assert.equal(s1.transitionNonce, 1);

  const s2 = handleResetView(s1);
  assert.equal(s2.activePreset, 'hero');
  assert.equal(s2.transitionNonce, 2);
});

test('auto-rotate toggle and controls dock collapse toggle cleanly', () => {
  const s0 = createInitialShowcaseState();
  const s1 = handleToggleAutoRotate(s0);
  assert.equal(s1.autoRotate, false);
  const s2 = handleToggleAutoRotate(s1);
  assert.equal(s2.autoRotate, true);

  const s3 = handleToggleControls(s2);
  assert.equal(s3.controlsExpanded, false);
  const s4 = handleToggleControls(s3);
  assert.equal(s4.controlsExpanded, true);
});

test('all camera presets stay within configured orbit distance limits', () => {
  for (const preset of Object.values(CAMERA_PRESETS)) {
    const dist = vec3Distance(preset.position, preset.target);
    assert.ok(
      dist >= CAMERA_LIMITS.minDistance && dist <= CAMERA_LIMITS.maxDistance,
      `Preset ${preset.id} distance ${dist.toFixed(2)} outside [${CAMERA_LIMITS.minDistance}, ${CAMERA_LIMITS.maxDistance}]`
    );
  }
});

test('exponential damping converges monotonically toward target and clamps dt spikes', () => {
  const step1 = dampValue(0, 10, 5, 0.016);
  const step2 = dampValue(step1, 10, 5, 0.016);
  assert.ok(step1 > 0 && step1 < 10);
  assert.ok(step2 > step1 && step2 < 10);

  const spike = dampValue(0, 10, 5, 5.0);
  const clamped = dampValue(0, 10, 5, 0.25);
  assert.equal(spike, clamped);
});

test('formatLoadErrorMessage extracts message or falls back cleanly', () => {
  assert.equal(formatLoadErrorMessage(new Error('404 Not Found')), '404 Not Found');
  assert.equal(formatLoadErrorMessage('Corrupted GLB'), 'Corrupted GLB');
  assert.ok(formatLoadErrorMessage(null).includes('無法載入'));
});
