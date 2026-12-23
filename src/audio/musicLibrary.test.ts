import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVisualNoteSpans,
  collectDueNoteIndices,
  computeVisualEndTime,
  formatPlaybackTime,
  getMusicPieceById,
  getVisualActiveMidisAtTime,
  MUSIC_LIBRARY,
} from './musicLibrary';
import { PIANO_MIDI_MAX, PIANO_MIDI_MIN } from './pianoSamples';

test('music library contains Twinkle Twinkle Little Star and Ode to Joy with bilingual titles', () => {
  assert.equal(MUSIC_LIBRARY.length, 2);

  const twinkle = getMusicPieceById('twinkle-twinkle');
  assert.ok(twinkle);
  assert.equal(twinkle.titleEn, 'Twinkle Twinkle Little Star');
  assert.equal(twinkle.titleZh, '小星星');
  assert.ok(twinkle.duration > 20);
  assert.ok(twinkle.tempoBpm > 60 && twinkle.tempoBpm < 160);

  const ode = getMusicPieceById('ode-to-joy');
  assert.ok(ode);
  assert.equal(ode.titleEn, 'Ode to Joy');
  assert.equal(ode.titleZh, '歡樂頌');
  assert.ok(ode.duration > 25);
  assert.ok(ode.tempoBpm > 60 && ode.tempoBpm < 160);

  assert.equal(getMusicPieceById('nonexistent'), undefined);
});

test('all note events have valid MIDI pitches, sorted onset times, positive durations, and safe velocities', () => {
  for (const piece of MUSIC_LIBRARY) {
    assert.ok(piece.notes.length > 40, `${piece.id} should contain a complete arrangement`);
    let prevStart = -1;
    let hasChord = false;

    for (let i = 0; i < piece.notes.length; i++) {
      const note = piece.notes[i];
      assert.ok(
        note.midi >= PIANO_MIDI_MIN && note.midi <= PIANO_MIDI_MAX,
        `${piece.id} MIDI ${note.midi} out of range`
      );
      assert.ok(note.startTime >= prevStart, `${piece.id} notes must be sorted by startTime`);
      assert.ok(note.duration > 0, `${piece.id} duration must be positive`);
      assert.ok(note.velocity >= 0.15 && note.velocity <= 1, `${piece.id} velocity out of range`);
      assert.ok(
        note.startTime + note.duration <= piece.duration + 0.001,
        `${piece.id} note exceeds piece duration`
      );
      if (i > 0 && Math.abs(note.startTime - piece.notes[i - 1].startTime) < 0.001) {
        hasChord = true;
      }
      prevStart = note.startTime;
    }

    assert.ok(hasChord, `${piece.id} should include simultaneous notes/chords`);
  }
});

test('opening melodies match authentic public-domain themes', () => {
  const twinkle = getMusicPieceById('twinkle-twinkle')!;
  const twinkleTopOpening = twinkle.notes
    .filter((n) => n.midi >= 60)
    .slice(0, 7)
    .map((n) => n.midi);
  // C4 C4 G4 G4 A4 A4 G4
  assert.deepEqual(twinkleTopOpening, [60, 60, 67, 67, 69, 69, 67]);

  const ode = getMusicPieceById('ode-to-joy')!;
  const odeTopOpening = ode.notes
    .filter((n) => n.midi >= 60)
    .slice(0, 8)
    .map((n) => n.midi);
  // E4 E4 F4 G4 G4 F4 E4 D4
  assert.deepEqual(odeTopOpening, [64, 64, 65, 67, 67, 65, 64, 62]);
});

test('visual note spans leave a rebound gap between repeated same-pitch notes', () => {
  const noteA = { midi: 60, startTime: 0, duration: 0.5, velocity: 0.8 };
  const noteB = { midi: 60, startTime: 0.5, duration: 0.5, velocity: 0.8 };
  const capped = computeVisualEndTime(noteA, noteB.startTime);
  assert.ok(capped < noteB.startTime, 'Expected brief visual rebound gap before repeat');

  const spans = buildVisualNoteSpans([noteA, noteB]);
  assert.deepEqual(getVisualActiveMidisAtTime(spans, 0.1), [60]);
  assert.deepEqual(getVisualActiveMidisAtTime(spans, 0.48), []);
  assert.deepEqual(getVisualActiveMidisAtTime(spans, 0.52), [60]);
  assert.deepEqual(getVisualActiveMidisAtTime(spans, 1.2), []);
});

test('lookahead window collector and time formatter behave deterministically', () => {
  const notes = [
    { midi: 60, startTime: 0.0, duration: 0.5, velocity: 0.8 },
    { midi: 64, startTime: 0.0, duration: 0.5, velocity: 0.8 },
    { midi: 67, startTime: 0.25, duration: 0.5, velocity: 0.8 },
    { midi: 72, startTime: 1.0, duration: 0.5, velocity: 0.8 },
  ];
  assert.deepEqual(collectDueNoteIndices(notes, 0, 0.15), [0, 1]);
  assert.deepEqual(collectDueNoteIndices(notes, 2, 0.3), [2]);
  assert.deepEqual(collectDueNoteIndices(notes, 3, 0.5), []);

  assert.equal(formatPlaybackTime(-3), '0:00');
  assert.equal(formatPlaybackTime(0), '0:00');
  assert.equal(formatPlaybackTime(9.8), '0:09');
  assert.equal(formatPlaybackTime(65), '1:05');
});
