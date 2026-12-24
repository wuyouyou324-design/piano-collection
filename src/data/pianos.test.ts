import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMERA_LIMITS, CAMERA_PRESET_ORDER, vec3Distance } from '../scene/pianoConfig';
import {
  buildPianoSearchQuery,
  getPianoById,
  parsePianoIdFromSearch,
  PIANO_CATALOG,
} from './pianos';

test('piano catalog includes Steinway Model D, Yamaha CFX, and Bösendorfer Imperial 290 with unique assets', () => {
  assert.ok(PIANO_CATALOG.length >= 3);
  const ids = new Set(PIANO_CATALOG.map((p) => p.id));
  const models = new Set(PIANO_CATALOG.map((p) => p.model3D));
  const thumbs = new Set(PIANO_CATALOG.map((p) => p.thumbnailKey));

  assert.equal(ids.size, PIANO_CATALOG.length);
  assert.equal(models.size, PIANO_CATALOG.length);
  assert.equal(thumbs.size, PIANO_CATALOG.length);

  assert.ok(getPianoById('steinway-model-d'));
  assert.ok(getPianoById('yamaha-cfx'));
  const imperial = getPianoById('bosendorfer-imperial-290');
  assert.ok(imperial);
  assert.equal(imperial?.keyCount, 97);
  assert.equal(getPianoById('unknown-piano'), null);
});

test('every piano defines valid camera presets within orbit distance limits and complete metadata', () => {
  for (const piano of PIANO_CATALOG) {
    assert.ok(piano.brand.length > 0);
    assert.ok(piano.model.length > 0);
    assert.ok(piano.shortDescription.length > 0);
    assert.ok(piano.description.length > 0);
    assert.ok(piano.specifications.length >= 4);
    assert.ok(piano.model3D.endsWith('.glb'));
    assert.ok(piano.audioConfig.profileId.length > 0);
    assert.ok(piano.audioConfig.baseUrl.startsWith('/'));

    for (const presetId of CAMERA_PRESET_ORDER) {
      const preset = piano.cameraPresets[presetId];
      assert.ok(preset, `${piano.id} missing preset ${presetId}`);
      const dist = vec3Distance(preset.position, preset.target);
      assert.ok(
        dist >= CAMERA_LIMITS.minDistance && dist <= CAMERA_LIMITS.maxDistance,
        `${piano.id} preset ${presetId} distance ${dist.toFixed(2)} out of bounds`
      );
    }
  }
});

test('URL query helpers preserve unrelated flags when switching between gallery and exhibition views', () => {
  assert.equal(parsePianoIdFromSearch('?piano=yamaha-cfx'), 'yamaha-cfx');
  assert.equal(parsePianoIdFromSearch('?piano=bosendorfer-imperial-290'), 'bosendorfer-imperial-290');
  assert.equal(parsePianoIdFromSearch('?piano=invalid'), null);
  assert.equal(parsePianoIdFromSearch(''), null);

  assert.equal(
    buildPianoSearchQuery('?missingAudio=1', 'yamaha-cfx'),
    '?missingAudio=1&piano=yamaha-cfx'
  );
  assert.equal(
    buildPianoSearchQuery('?missingAudio=1&piano=yamaha-cfx', null),
    '?missingAudio=1'
  );
  assert.equal(buildPianoSearchQuery('?piano=steinway-model-d', null), '');
  assert.equal(buildPianoSearchQuery('', 'bosendorfer-imperial-290'), '?piano=bosendorfer-imperial-290');
});
