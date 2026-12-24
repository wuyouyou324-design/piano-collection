import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLACK_KEY_COUNT,
  buildAllPianoKeysMeta,
  buildExtraBassKeysMeta,
  buildImperial97KeysMeta,
  clampVolume,
  computeReleaseSeconds,
  computeStereoPan,
  EXTRA_BASS_NATURAL_COUNT,
  EXTRA_BASS_SHARP_COUNT,
  formatActiveNotes,
  getBindingByCode,
  IMPERIAL_KEY_COUNT,
  IMPERIAL_MIDI_MIN,
  KEYBOARD_BINDINGS,
  midiToNoteName,
  PIANO_KEY_COUNT,
  PIANO_MIDI_MAX,
  PIANO_MIDI_MIN,
  SAMPLE_ZONES,
  selectNearestSampleZone,
  semitoneToPlaybackRate,
  volumeToGain,
  WHITE_KEY_COUNT,
} from './pianoSamples';

test('88-key metadata matches standard Steinway Model D layout (52 white, 36 black)', () => {
  const { all, whites, blacks } = buildAllPianoKeysMeta();
  assert.equal(all.length, PIANO_KEY_COUNT);
  assert.equal(whites.length, WHITE_KEY_COUNT);
  assert.equal(blacks.length, BLACK_KEY_COUNT);
  assert.equal(all[0].midi, PIANO_MIDI_MIN);
  assert.equal(all[0].noteName, 'A0');
  assert.equal(all[0].isBlack, false);
  assert.equal(all[1].noteName, 'A#0');
  assert.equal(all[1].isBlack, true);
  assert.equal(all[all.length - 1].midi, PIANO_MIDI_MAX);
  assert.equal(all[all.length - 1].noteName, 'C8');
  assert.equal(all[all.length - 1].isBlack, false);
});

test('midiToNoteName formats standard concert pitch octaves accurately', () => {
  assert.equal(midiToNoteName(21), 'A0');
  assert.equal(midiToNoteName(60), 'C4');
  assert.equal(midiToNoteName(61), 'C#4');
  assert.equal(midiToNoteName(69), 'A4');
  assert.equal(midiToNoteName(108), 'C8');
});

test('nearest sample zone selects exact or closest pitch zone with loaded fallback', () => {
  const exact = selectNearestSampleZone(60);
  assert.equal(exact?.id, 'C4');

  const near = selectNearestSampleZone(62); // D4 -> C4 (2) or Ds4 (1)
  assert.equal(near?.id, 'Ds4');

  // If only core priority-0 zones are loaded, bass notes still map cleanly to C4
  const loadedCore = new Set(SAMPLE_ZONES.filter((z) => z.priority === 0).map((z) => z.id));
  const fallback = selectNearestSampleZone(36, SAMPLE_ZONES, loadedCore);
  assert.equal(fallback?.id, 'C4');

  assert.equal(selectNearestSampleZone(60, []), null);
});

test('playback rate shifts by exact equal-temperament semitone ratios', () => {
  assert.equal(semitoneToPlaybackRate(60, 60), 1);
  assert.ok(Math.abs(semitoneToPlaybackRate(72, 60) - 2) < 1e-9);
  assert.ok(Math.abs(semitoneToPlaybackRate(48, 60) - 0.5) < 1e-9);
  assert.ok(Math.abs(semitoneToPlaybackRate(69, 60) - Math.pow(2, 9 / 12)) < 1e-9);
});

test('computer keyboard bindings cover A–L white keys and W E T Y U black keys without duplicates', () => {
  const codes = new Set<string>();
  const midis = new Set<number>();
  for (const b of KEYBOARD_BINDINGS) {
    assert.ok(!codes.has(b.code), `Duplicate key code ${b.code}`);
    assert.ok(!midis.has(b.midi), `Duplicate MIDI ${b.midi}`);
    codes.add(b.code);
    midis.add(b.midi);
  }
  assert.equal(getBindingByCode('KeyA')?.noteName, 'C4');
  assert.equal(getBindingByCode('KeyL')?.noteName, 'D5');
  assert.equal(getBindingByCode('KeyW')?.noteName, 'C#4');
  assert.equal(getBindingByCode('KeyU')?.noteName, 'A#4');
  assert.equal(getBindingByCode('KeyR'), undefined);
});

test('release decay, stereo pan, volume curve, and active chord formatting behave smoothly', () => {
  assert.ok(computeReleaseSeconds(21) > computeReleaseSeconds(108));
  assert.ok(computeStereoPan(21) < 0 && computeStereoPan(108) > 0);
  assert.equal(clampVolume(1.5), 1);
  assert.equal(clampVolume(-0.2), 0);
  assert.equal(volumeToGain(0.8, true), 0);
  assert.ok(volumeToGain(0.8, false) > volumeToGain(0.4, false));
  assert.equal(formatActiveNotes([67, 60, 64]), 'C4 · E4 · G4');
  assert.equal(formatActiveNotes([]), '');
});

test('Bösendorfer 290 Imperial 97-key metadata adds exact 9 extra bass keys (C0–G#0)', () => {
  const extra = buildExtraBassKeysMeta();
  assert.equal(extra.all.length, 9);
  assert.equal(extra.naturals.length, EXTRA_BASS_NATURAL_COUNT);
  assert.equal(extra.sharps.length, EXTRA_BASS_SHARP_COUNT);
  assert.deepEqual(
    extra.naturals.map((k) => k.noteName),
    ['C0', 'D0', 'E0', 'F0', 'G0']
  );
  assert.deepEqual(
    extra.sharps.map((k) => k.noteName),
    ['C#0', 'D#0', 'F#0', 'G#0']
  );
  assert.ok(extra.all.every((k) => k.isExtraBass === true));

  const full = buildImperial97KeysMeta();
  assert.equal(full.all.length, IMPERIAL_KEY_COUNT);
  assert.equal(full.all[0].midi, IMPERIAL_MIDI_MIN);
  assert.equal(full.all[0].noteName, 'C0');
  assert.equal(full.all[9].midi, PIANO_MIDI_MIN);
  assert.equal(full.all[9].noteName, 'A0');
  assert.equal(full.all[full.all.length - 1].midi, PIANO_MIDI_MAX);
  assert.equal(full.all[full.all.length - 1].noteName, 'C8');

  // Extra bass keys map cleanly to A0.mp3 shifted down 1..9 semitones with longer release & wider bass pan
  assert.equal(selectNearestSampleZone(12)?.id, 'A0');
  assert.ok(Math.abs(semitoneToPlaybackRate(12, 21) - Math.pow(2, -9 / 12)) < 1e-9);
  assert.ok(computeReleaseSeconds(12) > computeReleaseSeconds(21));
  assert.ok(computeStereoPan(12) <= computeStereoPan(21));
});
