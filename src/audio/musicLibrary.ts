/**
 * Structured, public-domain built-in piano repertoire for the Steinway & Sons Model D.
 * Pure data and deterministic timeline helpers with zero DOM or Web Audio dependencies.
 */

export interface NoteEvent {
  /** Standard MIDI note number (21 = A0 through 108 = C8). */
  midi: number;
  /** Note onset in seconds from the beginning of the piece. */
  startTime: number;
  /** Audible note duration in seconds before damper release. */
  duration: number;
  /** Normalized strike velocity in [0.15, 1.0]. */
  velocity: number;
}

export interface MusicPiece {
  id: string;
  titleEn: string;
  titleZh: string;
  composer: string;
  tempoBpm: number;
  /** Total musical length in seconds (including the final held chord). */
  duration: number;
  notes: NoteEvent[];
}

type BeatNote = [midi: number, beat: number, beats: number, velocity: number];

const MIN_ARTICULATION_GAP_SECONDS = 0.045;

/**
 * Convert beat-indexed score tuples into time-ordered second-based NoteEvents.
 */
function buildNotesFromBeats(bpm: number, beatNotes: BeatNote[]): {
  notes: NoteEvent[];
  duration: number;
} {
  const secPerBeat = 60 / bpm;
  const notes: NoteEvent[] = beatNotes.map(([midi, beat, beats, velocity]) => ({
    midi,
    startTime: Number((beat * secPerBeat).toFixed(4)),
    duration: Number((beats * secPerBeat).toFixed(4)),
    velocity,
  }));

  notes.sort((a, b) => a.startTime - b.startTime || a.midi - b.midi);

  let maxEnd = 0;
  for (const note of notes) {
    const end = note.startTime + note.duration;
    if (end > maxEnd) {
      maxEnd = end;
    }
  }

  return {
    notes,
    duration: Number(maxEnd.toFixed(4)),
  };
}

/**
 * Twinkle Twinkle Little Star (小星星)
 * Melody: "Ah! vous dirai-je, maman" (French traditional, 1761, public domain).
 * Key: C major · 4/4 · 104 BPM · Complete A–B–A form with gentle Alberti-style accompaniment.
 */
const TWINKLE_BPM = 104;
const TWINKLE_BEATS: BeatNote[] = [
  // --- Section A (Bars 1–4) ---
  // Bar 1 (C): C4 C4 G4 G4
  [60, 0, 0.92, 0.80],
  [60, 1, 0.92, 0.74],
  [67, 2, 0.92, 0.84],
  [67, 3, 0.92, 0.78],
  [48, 0, 1.85, 0.48], // C3
  [55, 1, 0.90, 0.36], // G3
  [52, 2, 1.85, 0.44], // E3
  [55, 3, 0.90, 0.36], // G3

  // Bar 2 (F -> C): A4 A4 G4(2)
  [69, 4, 0.92, 0.86],
  [69, 5, 0.92, 0.80],
  [67, 6, 1.82, 0.82],
  [53, 4, 1.85, 0.48], // F3
  [57, 5, 0.90, 0.36], // A3
  [52, 6, 1.85, 0.46], // E3
  [55, 7, 0.90, 0.34], // G3

  // Bar 3 (G/D -> C): F4 F4 E4 E4
  [65, 8, 0.92, 0.78],
  [65, 9, 0.92, 0.74],
  [64, 10, 0.92, 0.76],
  [64, 11, 0.92, 0.72],
  [50, 8, 1.85, 0.44], // D3
  [55, 9, 0.90, 0.35], // G3
  [48, 10, 1.85, 0.46], // C3
  [55, 11, 0.90, 0.34], // G3

  // Bar 4 (G7 -> C): D4 D4 C4(2)
  [62, 12, 0.92, 0.74],
  [62, 13, 0.92, 0.70],
  [60, 14, 1.85, 0.80],
  [47, 12, 1.85, 0.44], // B2
  [53, 13, 0.90, 0.34], // F3
  [48, 14, 1.85, 0.48], // C3
  [52, 14, 1.85, 0.38], // E3

  // --- Section B (Bars 5–8) ---
  // Bar 5 (C -> G/B): G4 G4 F4 F4
  [67, 16, 0.92, 0.82],
  [67, 17, 0.92, 0.76],
  [65, 18, 0.92, 0.78],
  [65, 19, 0.92, 0.73],
  [48, 16, 1.85, 0.46], // C3
  [52, 17, 0.90, 0.36], // E3
  [47, 18, 1.85, 0.44], // B2
  [55, 19, 0.90, 0.35], // G3

  // Bar 6 (C -> G): E4 E4 D4(2)
  [64, 20, 0.92, 0.76],
  [64, 21, 0.92, 0.72],
  [62, 22, 1.82, 0.78],
  [48, 20, 1.85, 0.46], // C3
  [55, 21, 0.90, 0.35], // G3
  [43, 22, 1.85, 0.46], // G2
  [50, 23, 0.90, 0.34], // D3

  // Bar 7 (C -> G/B): G4 G4 F4 F4
  [67, 24, 0.92, 0.84],
  [67, 25, 0.92, 0.78],
  [65, 26, 0.92, 0.79],
  [65, 27, 0.92, 0.74],
  [48, 24, 1.85, 0.46], // C3
  [52, 25, 0.90, 0.36], // E3
  [47, 26, 1.85, 0.44], // B2
  [55, 27, 0.90, 0.35], // G3

  // Bar 8 (C -> G7): E4 E4 D4(2)
  [64, 28, 0.92, 0.78],
  [64, 29, 0.92, 0.73],
  [62, 30, 1.82, 0.76],
  [48, 28, 1.85, 0.46], // C3
  [55, 29, 0.90, 0.35], // G3
  [43, 30, 1.85, 0.46], // G2
  [53, 31, 0.90, 0.34], // F3

  // --- Section A' (Bars 9–12) ---
  // Bar 9 (C): C4 C4 G4 G4
  [60, 32, 0.92, 0.80],
  [60, 33, 0.92, 0.75],
  [67, 34, 0.92, 0.86],
  [67, 35, 0.92, 0.80],
  [48, 32, 1.85, 0.48], // C3
  [55, 33, 0.90, 0.37], // G3
  [52, 34, 1.85, 0.46], // E3
  [55, 35, 0.90, 0.36], // G3

  // Bar 10 (F -> C): A4 A4 G4(2)
  [69, 36, 0.92, 0.88],
  [69, 37, 0.92, 0.82],
  [67, 38, 1.82, 0.83],
  [53, 36, 1.85, 0.50], // F3
  [57, 37, 0.90, 0.38], // A3
  [52, 38, 1.85, 0.46], // E3
  [55, 39, 0.90, 0.35], // G3

  // Bar 11 (G/D -> C): F4 F4 E4 E4
  [65, 40, 0.92, 0.78],
  [65, 41, 0.92, 0.74],
  [64, 42, 0.92, 0.76],
  [64, 43, 0.92, 0.72],
  [50, 40, 1.85, 0.44], // D3
  [55, 41, 0.90, 0.35], // G3
  [48, 42, 1.85, 0.46], // C3
  [55, 43, 0.90, 0.34], // G3

  // Bar 12 (G7 -> C final chord): D4 D4 C4+E4(2.8)
  [62, 44, 0.92, 0.74],
  [62, 45, 0.92, 0.68],
  [43, 44, 1.85, 0.46], // G2
  [53, 45, 0.90, 0.34], // F3

  [48, 46, 2.8, 0.52], // C3
  [55, 46, 2.8, 0.44], // G3
  [60, 46, 2.8, 0.78], // C4
  [64, 46, 2.8, 0.66], // E4
];

/**
 * Ode to Joy (歡樂頌)
 * Ludwig van Beethoven, Symphony No. 9 in D minor, Op. 125 (1824, public domain).
 * Key: C major · 4/4 · 114 BPM · Complete 16-bar primary theme with warm chordal bass.
 */
const ODE_BPM = 114;
const ODE_BEATS: BeatNote[] = [
  // --- Phrase A1 (Bars 1–4) ---
  // Bar 1 (C): E4 E4 F4 G4
  [64, 0, 0.92, 0.84],
  [64, 1, 0.92, 0.78],
  [65, 2, 0.92, 0.82],
  [67, 3, 0.92, 0.86],
  [48, 0, 1.88, 0.52], // C3
  [55, 0, 1.88, 0.38], // G3
  [48, 2, 1.88, 0.48], // C3
  [55, 2, 1.88, 0.36], // G3

  // Bar 2 (G): G4 F4 E4 D4
  [67, 4, 0.92, 0.86],
  [65, 5, 0.92, 0.80],
  [64, 6, 0.92, 0.78],
  [62, 7, 0.92, 0.75],
  [47, 4, 1.88, 0.48], // B2
  [55, 4, 1.88, 0.36], // G3
  [43, 6, 1.88, 0.48], // G2
  [53, 6, 1.88, 0.35], // F3

  // Bar 3 (C): C4 C4 D4 E4
  [60, 8, 0.92, 0.78],
  [60, 9, 0.92, 0.75],
  [62, 10, 0.92, 0.80],
  [64, 11, 0.92, 0.84],
  [48, 8, 1.88, 0.50], // C3
  [55, 8, 1.88, 0.36], // G3
  [48, 10, 1.88, 0.48], // C3
  [55, 10, 1.88, 0.36], // G3

  // Bar 4 (G): E4(1.5) D4(0.5) D4(2)
  [64, 12, 1.42, 0.82],
  [62, 13.5, 0.45, 0.74],
  [62, 14, 1.85, 0.78],
  [43, 12, 1.88, 0.48], // G2
  [55, 12, 1.88, 0.36], // G3
  [43, 14, 1.88, 0.46], // G2
  [47, 14, 1.88, 0.36], // B2

  // --- Phrase A2 (Bars 5–8) ---
  // Bar 5 (C): E4 E4 F4 G4
  [64, 16, 0.92, 0.86],
  [64, 17, 0.92, 0.80],
  [65, 18, 0.92, 0.84],
  [67, 19, 0.92, 0.88],
  [48, 16, 1.88, 0.54], // C3
  [55, 16, 1.88, 0.40], // G3
  [48, 18, 1.88, 0.50], // C3
  [55, 18, 1.88, 0.38], // G3

  // Bar 6 (G): G4 F4 E4 D4
  [67, 20, 0.92, 0.88],
  [65, 21, 0.92, 0.82],
  [64, 22, 0.92, 0.80],
  [62, 23, 0.92, 0.77],
  [47, 20, 1.88, 0.48], // B2
  [55, 20, 1.88, 0.36], // G3
  [43, 22, 1.88, 0.48], // G2
  [53, 22, 1.88, 0.36], // F3

  // Bar 7 (C): C4 C4 D4 E4
  [60, 24, 0.92, 0.80],
  [60, 25, 0.92, 0.77],
  [62, 26, 0.92, 0.82],
  [64, 27, 0.92, 0.85],
  [48, 24, 1.88, 0.50], // C3
  [55, 24, 1.88, 0.38], // G3
  [48, 26, 1.88, 0.48], // C3
  [55, 26, 1.88, 0.38], // G3

  // Bar 8 (G7 -> C): D4(1.5) C4(0.5) C4(2)
  [62, 28, 1.42, 0.80],
  [60, 29.5, 0.45, 0.76],
  [60, 30, 1.85, 0.84],
  [43, 28, 1.88, 0.48], // G2
  [53, 28, 1.88, 0.36], // F3
  [48, 30, 1.88, 0.52], // C3
  [52, 30, 1.88, 0.38], // E3
  [55, 30, 1.88, 0.38], // G3

  // --- Phrase B (Bars 9–12) ---
  // Bar 9 (G -> C): D4 D4 E4 C4
  [62, 32, 0.92, 0.80],
  [62, 33, 0.92, 0.76],
  [64, 34, 0.92, 0.82],
  [60, 35, 0.92, 0.76],
  [47, 32, 1.88, 0.46], // B2
  [55, 32, 1.88, 0.36], // G3
  [48, 34, 1.88, 0.48], // C3
  [55, 34, 1.88, 0.36], // G3

  // Bar 10 (G -> C): D4 E4/F4 E4 C4
  [62, 36, 0.92, 0.82],
  [64, 37, 0.45, 0.80],
  [65, 37.5, 0.45, 0.84],
  [64, 38, 0.92, 0.82],
  [60, 39, 0.92, 0.76],
  [47, 36, 1.88, 0.46], // B2
  [55, 36, 1.88, 0.36], // G3
  [48, 38, 1.88, 0.48], // C3
  [55, 38, 1.88, 0.36], // G3

  // Bar 11 (G -> G7): D4 E4/F4 E4 D4
  [62, 40, 0.92, 0.84],
  [64, 41, 0.45, 0.82],
  [65, 41.5, 0.45, 0.86],
  [64, 42, 0.92, 0.84],
  [62, 43, 0.92, 0.80],
  [47, 40, 1.88, 0.48], // B2
  [55, 40, 1.88, 0.36], // G3
  [43, 42, 1.88, 0.48], // G2
  [53, 42, 1.88, 0.36], // F3

  // Bar 12 (C -> G turnaround): C4 D4 G3(2)
  [60, 44, 0.92, 0.80],
  [62, 45, 0.92, 0.78],
  [55, 46, 1.82, 0.76], // G3
  [48, 44, 0.92, 0.48], // C3
  [52, 44, 0.92, 0.36], // E3
  [43, 45, 0.92, 0.48], // G2
  [50, 45, 0.92, 0.36], // D3
  [43, 46, 1.85, 0.48], // G2
  [47, 46, 1.85, 0.36], // B2
  [50, 46, 1.85, 0.36], // D3

  // --- Phrase A3 Finale (Bars 13–16) ---
  // Bar 13 (C): E4 E4 F4 G4
  [64, 48, 0.92, 0.88],
  [64, 49, 0.92, 0.82],
  [65, 50, 0.92, 0.86],
  [67, 51, 0.92, 0.90],
  [48, 48, 1.88, 0.56], // C3
  [55, 48, 1.88, 0.42], // G3
  [48, 50, 1.88, 0.52], // C3
  [55, 50, 1.88, 0.40], // G3

  // Bar 14 (G): G4 F4 E4 D4
  [67, 52, 0.92, 0.90],
  [65, 53, 0.92, 0.84],
  [64, 54, 0.92, 0.82],
  [62, 55, 0.92, 0.78],
  [47, 52, 1.88, 0.50], // B2
  [55, 52, 1.88, 0.38], // G3
  [43, 54, 1.88, 0.50], // G2
  [53, 54, 1.88, 0.38], // F3

  // Bar 15 (C): C4 C4 D4 E4
  [60, 56, 0.92, 0.82],
  [60, 57, 0.92, 0.78],
  [62, 58, 0.92, 0.84],
  [64, 59, 0.92, 0.86],
  [48, 56, 1.88, 0.52], // C3
  [55, 56, 1.88, 0.40], // G3
  [48, 58, 1.88, 0.50], // C3
  [52, 58, 1.88, 0.38], // E3

  // Bar 16 (G7 -> C triumphant final chord): D4(1.5) C4(0.5) [C3+G3+C4+E4+G4](2.8)
  [62, 60, 1.42, 0.82],
  [60, 61.5, 0.45, 0.78],
  [43, 60, 1.88, 0.50], // G2
  [53, 60, 1.88, 0.38], // F3

  [48, 62, 2.8, 0.58], // C3
  [55, 62, 2.8, 0.48], // G3
  [60, 62, 2.8, 0.86], // C4
  [64, 62, 2.8, 0.76], // E4
  [67, 62, 2.8, 0.74], // G4
];

const twinkleBuilt = buildNotesFromBeats(TWINKLE_BPM, TWINKLE_BEATS);
const odeBuilt = buildNotesFromBeats(ODE_BPM, ODE_BEATS);

export const MUSIC_LIBRARY: readonly MusicPiece[] = [
  {
    id: 'twinkle-twinkle',
    titleEn: 'Twinkle Twinkle Little Star',
    titleZh: '小星星',
    composer: 'Traditional (1761)',
    tempoBpm: TWINKLE_BPM,
    duration: twinkleBuilt.duration,
    notes: twinkleBuilt.notes,
  },
  {
    id: 'ode-to-joy',
    titleEn: 'Ode to Joy',
    titleZh: '歡樂頌',
    composer: 'Ludwig van Beethoven',
    tempoBpm: ODE_BPM,
    duration: odeBuilt.duration,
    notes: odeBuilt.notes,
  },
];

export function getMusicPieceById(pieceId: string | null): MusicPiece | undefined {
  if (!pieceId) {
    return undefined;
  }
  return MUSIC_LIBRARY.find((piece) => piece.id === pieceId);
}

/**
 * Compute the visual key-down end time for a note, leaving a brief rebound gap
 * if the same MIDI pitch is re-struck right afterward so 3D key bounces stay distinct.
 */
export function computeVisualEndTime(
  note: NoteEvent,
  nextSameMidiStartTime: number | null
): number {
  const nominalEnd = note.startTime + note.duration;
  if (nextSameMidiStartTime === null) {
    return nominalEnd;
  }
  const cappedEnd = nextSameMidiStartTime - MIN_ARTICULATION_GAP_SECONDS;
  return Math.max(note.startTime + 0.04, Math.min(nominalEnd, cappedEnd));
}

export interface VisualNoteSpan {
  midi: number;
  startTime: number;
  visualEndTime: number;
}

/**
 * Precompute visual depression spans for every note in a piece (called once on play/load,
 * zero allocations in the animation frame loop).
 */
export function buildVisualNoteSpans(notes: readonly NoteEvent[]): VisualNoteSpan[] {
  const lastIndexByMidi = new Map<number, number>();
  const spans: VisualNoteSpan[] = new Array(notes.length);

  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    spans[i] = {
      midi: note.midi,
      startTime: note.startTime,
      visualEndTime: note.startTime + note.duration,
    };

    const prevIdx = lastIndexByMidi.get(note.midi);
    if (prevIdx !== undefined) {
      spans[prevIdx].visualEndTime = computeVisualEndTime(notes[prevIdx], note.startTime);
    }
    lastIndexByMidi.set(note.midi, i);
  }

  return spans;
}

/**
 * Return the sorted unique MIDI pitches visually depressed at a given playback timestamp.
 */
export function getVisualActiveMidisAtTime(
  spans: readonly VisualNoteSpan[],
  timeSeconds: number
): number[] {
  if (timeSeconds < 0) {
    return [];
  }
  const active = new Set<number>();
  for (let i = 0; i < spans.length; i++) {
    const span = spans[i];
    if (span.startTime > timeSeconds) {
      break;
    }
    if (timeSeconds < span.visualEndTime) {
      active.add(span.midi);
    }
  }
  return Array.from(active).sort((a, b) => a - b);
}

/**
 * Return the index range of sorted notes that start in [fromTime, toTime) for lookahead scheduling.
 */
export function collectDueNoteIndices(
  notes: readonly NoteEvent[],
  startIndex: number,
  windowEndTime: number
): number[] {
  const indices: number[] = [];
  for (let i = startIndex; i < notes.length; i++) {
    if (notes[i].startTime < windowEndTime) {
      indices.push(i);
    } else {
      break;
    }
  }
  return indices;
}

/** Format seconds as M:SS with clamped non-negative values. */
export function formatPlaybackTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? Math.floor(seconds) : 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
