/**
 * Pure music theory, sample-zone mapping, and computer keyboard bindings
 * for the 88-key Steinway & Sons Model D (MIDI 21 = A0 through MIDI 108 = C8).
 */

export const PIANO_MIDI_MIN = 21; // A0
export const PIANO_MIDI_MAX = 108; // C8
export const PIANO_KEY_COUNT = 88;
export const WHITE_KEY_COUNT = 52;
export const BLACK_KEY_COUNT = 36;

// Bösendorfer 290 Imperial extended 97-key range (C0 = MIDI 12 through C8 = MIDI 108)
export const IMPERIAL_MIDI_MIN = 12; // C0 (Sub-contra C)
export const IMPERIAL_KEY_COUNT = 97;
export const EXTRA_BASS_NATURAL_COUNT = 5; // C0, D0, E0, F0, G0
export const EXTRA_BASS_SHARP_COUNT = 4; // C#0, D#0, F#0, G#0

export const PIANO_AUDIO_BASE_URL = '/audio/piano';

export const NOTE_NAMES_SHARP = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

export type AudioStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface SampleZone {
  id: string;
  file: string;
  midi: number;
  /** Priority 0 loads first so the central C4–D5 octave is playable immediately. */
  priority: 0 | 1;
}

/**
 * 22 authentic Salamander Grand Piano (Yamaha C5, CC-BY 3.0) zones spanning A0–C8.
 * Central range C3–C6 uses minor-third spacing (max ±1.5 semitone shift) for natural tone.
 */
export const SAMPLE_ZONES: SampleZone[] = [
  // Priority 0: Core middle register (~410 KB) loaded first
  { id: 'C4', file: 'C4.mp3', midi: 60, priority: 0 },
  { id: 'Ds4', file: 'Ds4.mp3', midi: 63, priority: 0 },
  { id: 'Fs4', file: 'Fs4.mp3', midi: 66, priority: 0 },
  { id: 'A4', file: 'A4.mp3', midi: 69, priority: 0 },
  { id: 'C5', file: 'C5.mp3', midi: 72, priority: 0 },
  { id: 'Ds5', file: 'Ds5.mp3', midi: 75, priority: 0 },

  // Priority 1: Remaining bass, upper-mid, and treble octaves
  { id: 'A0', file: 'A0.mp3', midi: 21, priority: 1 },
  { id: 'Ds1', file: 'Ds1.mp3', midi: 27, priority: 1 },
  { id: 'A1', file: 'A1.mp3', midi: 33, priority: 1 },
  { id: 'Ds2', file: 'Ds2.mp3', midi: 39, priority: 1 },
  { id: 'A2', file: 'A2.mp3', midi: 45, priority: 1 },
  { id: 'C3', file: 'C3.mp3', midi: 48, priority: 1 },
  { id: 'Ds3', file: 'Ds3.mp3', midi: 51, priority: 1 },
  { id: 'Fs3', file: 'Fs3.mp3', midi: 54, priority: 1 },
  { id: 'A3', file: 'A3.mp3', midi: 57, priority: 1 },
  { id: 'Fs5', file: 'Fs5.mp3', midi: 78, priority: 1 },
  { id: 'A5', file: 'A5.mp3', midi: 81, priority: 1 },
  { id: 'C6', file: 'C6.mp3', midi: 84, priority: 1 },
  { id: 'Fs6', file: 'Fs6.mp3', midi: 90, priority: 1 },
  { id: 'C7', file: 'C7.mp3', midi: 96, priority: 1 },
  { id: 'Fs7', file: 'Fs7.mp3', midi: 102, priority: 1 },
  { id: 'C8', file: 'C8.mp3', midi: 108, priority: 1 },
];

export interface PianoKeyMeta {
  midi: number;
  noteName: string;
  isBlack: boolean;
  /** True for the 9 sub-bass extension keys (C0–G#0) unique to the Bösendorfer 290 Imperial. */
  isExtraBass?: boolean;
  /** Index within the key color group, sorted low (-X) to high (+X). */
  colorIndex: number;
}

const BLACK_SEMITONES = new Set([1, 3, 6, 8, 10]);

export function isBlackMidi(midi: number): boolean {
  return BLACK_SEMITONES.has(((midi % 12) + 12) % 12);
}

export function midiToNoteName(midi: number): string {
  const pitchClass = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES_SHARP[pitchClass]}${octave}`;
}

export function buildAllPianoKeysMeta(): {
  all: PianoKeyMeta[];
  whites: PianoKeyMeta[];
  blacks: PianoKeyMeta[];
} {
  const all: PianoKeyMeta[] = [];
  const whites: PianoKeyMeta[] = [];
  const blacks: PianoKeyMeta[] = [];
  for (let midi = PIANO_MIDI_MIN; midi <= PIANO_MIDI_MAX; midi++) {
    const black = isBlackMidi(midi);
    const meta: PianoKeyMeta = {
      midi,
      noteName: midiToNoteName(midi),
      isBlack: black,
      colorIndex: black ? blacks.length : whites.length,
    };
    all.push(meta);
    if (black) {
      blacks.push(meta);
    } else {
      whites.push(meta);
    }
  }
  return { all, whites, blacks };
}

/**
 * Extra 9 sub-bass keys (C0–G#0, MIDI 12–20) unique to the Bösendorfer 290 Imperial:
 *   - 5 black-finished natural keys: C0 (12), D0 (14), E0 (16), F0 (17), G0 (19)
 *   - 4 raised sharp keys: C#0 (13), D#0 (15), F#0 (18), G#0 (20)
 */
export function buildExtraBassKeysMeta(): {
  all: PianoKeyMeta[];
  naturals: PianoKeyMeta[];
  sharps: PianoKeyMeta[];
} {
  const all: PianoKeyMeta[] = [];
  const naturals: PianoKeyMeta[] = [];
  const sharps: PianoKeyMeta[] = [];
  for (let midi = IMPERIAL_MIDI_MIN; midi < PIANO_MIDI_MIN; midi++) {
    const black = isBlackMidi(midi);
    const meta: PianoKeyMeta = {
      midi,
      noteName: midiToNoteName(midi),
      isBlack: black,
      isExtraBass: true,
      colorIndex: black ? sharps.length : naturals.length,
    };
    all.push(meta);
    if (black) {
      sharps.push(meta);
    } else {
      naturals.push(meta);
    }
  }
  return { all, naturals, sharps };
}

export function buildImperial97KeysMeta(): {
  all: PianoKeyMeta[];
  whites: PianoKeyMeta[];
  blacks: PianoKeyMeta[];
  extraBassNaturals: PianoKeyMeta[];
  extraBassSharps: PianoKeyMeta[];
} {
  const extra = buildExtraBassKeysMeta();
  const std = buildAllPianoKeysMeta();
  return {
    all: [...extra.all, ...std.all],
    whites: std.whites,
    blacks: std.blacks,
    extraBassNaturals: extra.naturals,
    extraBassSharps: extra.sharps,
  };
}

/**
 * Find the closest sample zone (preferring loaded zones when provided) so every
 * key from A0 to C8 plays smoothly even while secondary octaves finish loading.
 */
export function selectNearestSampleZone(
  midi: number,
  zones: readonly SampleZone[] = SAMPLE_ZONES,
  availableIds?: ReadonlySet<string>
): SampleZone | null {
  const pool =
    availableIds && availableIds.size > 0
      ? zones.filter((z) => availableIds.has(z.id))
      : zones;
  if (pool.length === 0) {
    return null;
  }
  let best = pool[0];
  let bestDiff = Math.abs(midi - best.midi);
  for (let i = 1; i < pool.length; i++) {
    const candidate = pool[i];
    const diff = Math.abs(midi - candidate.midi);
    if (diff < bestDiff) {
      best = candidate;
      bestDiff = diff;
    }
  }
  return best;
}

export function semitoneToPlaybackRate(targetMidi: number, rootMidi: number): number {
  return Math.pow(2, (targetMidi - rootMidi) / 12);
}

/** Slightly tighter natural damper release on higher strings, longer bloom on deep & sub-bass notes. */
export function computeReleaseSeconds(midi: number): number {
  if (midi < PIANO_MIDI_MIN) {
    const extraDepth = Math.min(1, (PIANO_MIDI_MIN - midi) / (PIANO_MIDI_MIN - IMPERIAL_MIDI_MIN));
    return 1.15 + extraDepth * 0.22;
  }
  const norm = Math.max(0, Math.min(1, (midi - PIANO_MIDI_MIN) / (PIANO_MIDI_MAX - PIANO_MIDI_MIN)));
  return 1.15 - norm * 0.72;
}

/** Subtle stereo pan following real concert grand player perspective (-0.48 sub-bass to +0.42 treble). */
export function computeStereoPan(midi: number): number {
  const norm = (midi - PIANO_MIDI_MIN) / (PIANO_MIDI_MAX - PIANO_MIDI_MIN);
  return Math.max(-0.48, Math.min(0.45, (norm - 0.5) * 0.84));
}

export interface KeyBinding {
  code: string;
  keyLabel: string;
  midi: number;
  noteName: string;
  isBlack: boolean;
}

/**
 * Ergonomic computer keyboard layout (C4–D5):
 *   White keys: A S D F G H J K L  -> C4 D4 E4 F4 G4 A4 B4 C5 D5
 *   Black keys: W E   T Y U        -> C#4 D#4  F#4 G#4 A#4
 */
export const KEYBOARD_BINDINGS: KeyBinding[] = [
  { code: 'KeyA', keyLabel: 'A', midi: 60, noteName: 'C4', isBlack: false },
  { code: 'KeyW', keyLabel: 'W', midi: 61, noteName: 'C#4', isBlack: true },
  { code: 'KeyS', keyLabel: 'S', midi: 62, noteName: 'D4', isBlack: false },
  { code: 'KeyE', keyLabel: 'E', midi: 63, noteName: 'D#4', isBlack: true },
  { code: 'KeyD', keyLabel: 'D', midi: 64, noteName: 'E4', isBlack: false },
  { code: 'KeyF', keyLabel: 'F', midi: 65, noteName: 'F4', isBlack: false },
  { code: 'KeyT', keyLabel: 'T', midi: 66, noteName: 'F#4', isBlack: true },
  { code: 'KeyG', keyLabel: 'G', midi: 67, noteName: 'G4', isBlack: false },
  { code: 'KeyY', keyLabel: 'Y', midi: 68, noteName: 'G#4', isBlack: true },
  { code: 'KeyH', keyLabel: 'H', midi: 69, noteName: 'A4', isBlack: false },
  { code: 'KeyU', keyLabel: 'U', midi: 70, noteName: 'A#4', isBlack: true },
  { code: 'KeyJ', keyLabel: 'J', midi: 71, noteName: 'B4', isBlack: false },
  { code: 'KeyK', keyLabel: 'K', midi: 72, noteName: 'C5', isBlack: false },
  { code: 'KeyL', keyLabel: 'L', midi: 74, noteName: 'D5', isBlack: false },
];

export const WHITE_KEY_BINDINGS = KEYBOARD_BINDINGS.filter((b) => !b.isBlack);
export const BLACK_KEY_BINDINGS = KEYBOARD_BINDINGS.filter((b) => b.isBlack);

const BINDING_BY_CODE = new Map<string, KeyBinding>(
  KEYBOARD_BINDINGS.map((b) => [b.code, b])
);

export function getBindingByCode(code: string): KeyBinding | undefined {
  return BINDING_BY_CODE.get(code);
}

/**
 * Clamp user volume to [0, 1] and apply a gentle perceptual curve so low volumes
 * remain musical and smooth.
 */
export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) {
    return 0.78;
  }
  return Math.max(0, Math.min(1, value));
}

export function volumeToGain(volume: number, muted: boolean): number {
  if (muted) {
    return 0;
  }
  const v = clampVolume(volume);
  return v * v * 0.92;
}

export function formatActiveNotes(midis: Iterable<number>): string {
  const sorted = Array.from(midis).sort((a, b) => a - b);
  if (sorted.length === 0) {
    return '';
  }
  return sorted.slice(0, 8).map(midiToNoteName).join(' · ');
}

export function shouldIgnoreKeyboardEvent(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}
