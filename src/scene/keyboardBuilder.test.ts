import test from 'node:test';
import assert from 'node:assert/strict';
import { pickNearestKeyByLocalXZ } from './keyboardBuilder';

const SAMPLE_ENTRIES = [
  { meta: { midi: 60, noteName: 'C4', isBlack: false, colorIndex: 23 }, centerX: 0.0 },
  { meta: { midi: 61, noteName: 'C#4', isBlack: true, colorIndex: 16 }, centerX: 0.012 },
  { meta: { midi: 62, noteName: 'D4', isBlack: false, colorIndex: 24 }, centerX: 0.024 },
  { meta: { midi: 64, noteName: 'E4', isBlack: false, colorIndex: 25 }, centerX: 0.048 },
];

test('pickNearestKeyByLocalXZ snaps front-half taps to nearest white key', () => {
  assert.equal(pickNearestKeyByLocalXZ(SAMPLE_ENTRIES, 0.002, 1.19, 1.153), 60);
  assert.equal(pickNearestKeyByLocalXZ(SAMPLE_ENTRIES, 0.011, 1.19, 1.153), 60); // front zone prefers white
  assert.equal(pickNearestKeyByLocalXZ(SAMPLE_ENTRIES, 0.013, 1.19, 1.153), 62);
  assert.equal(pickNearestKeyByLocalXZ(SAMPLE_ENTRIES, 0.025, 1.19, 1.153), 62);
  assert.equal(pickNearestKeyByLocalXZ(SAMPLE_ENTRIES, 0.049, 1.19, 1.153), 64);
});

test('pickNearestKeyByLocalXZ snaps rear-half taps near sharp/flat centers to black key', () => {
  assert.equal(pickNearestKeyByLocalXZ(SAMPLE_ENTRIES, 0.012, 1.11, 1.153), 61);
  assert.equal(pickNearestKeyByLocalXZ(SAMPLE_ENTRIES, 0.001, 1.11, 1.153), 60);
  assert.equal(pickNearestKeyByLocalXZ(SAMPLE_ENTRIES, 0.049, 1.11, 1.153), 64);
});

test('pickNearestKeyByLocalXZ returns null for empty entries', () => {
  assert.equal(pickNearestKeyByLocalXZ([], 0, 1.15, 1.153), null);
});
