import {
  buildVisualNoteSpans,
  collectDueNoteIndices,
  getMusicPieceById,
  getVisualActiveMidisAtTime,
  type MusicPiece,
  type VisualNoteSpan,
} from './musicLibrary';
import type { PianoAudioEngine } from './pianoAudioEngine';

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused';

export interface SequencerSnapshot {
  status: PlaybackStatus;
  pieceId: string | null;
  currentTime: number;
  duration: number;
  errorMessage: string | null;
}

const LOOKAHEAD_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_SECONDS = 0.14;
const START_LEAD_SECONDS = 0.04;
const END_TAIL_SECONDS = 0.35;
const UI_EMIT_INTERVAL_MS = 90;

/**
 * Web Audio clock-synchronized lookahead sequencer for built-in piano pieces.
 *
 * Audio notes are enqueued ahead of time onto the AudioContext hardware clock via
 * `PianoAudioEngine.scheduleNote`, never triggered individually by setTimeout.
 * Visual 3D key state is derived directly from the active playback clock in rAF.
 */
export class PianoSequencer {
  private readonly engine: PianoAudioEngine;
  private readonly onActiveKeysChange: (midis: number[]) => void;
  private readonly listeners = new Set<(snap: SequencerSnapshot) => void>();

  private snapshot: SequencerSnapshot = {
    status: 'idle',
    pieceId: null,
    currentTime: 0,
    duration: 0,
    errorMessage: null,
  };

  private piece: MusicPiece | null = null;
  private visualSpans: VisualNoteSpan[] = [];
  private nextNoteIndex = 0;

  // Monotonic session token cancels stale async loads when user stops or switches tracks
  private sessionToken = 0;

  // Dual clock reference: Web Audio hardware time when running, monotonic fallback otherwise
  private usingAudioClock = false;
  private songStartClock = 0;
  private pauseOffsetSeconds = 0;
  private lastUiEmitMs = 0;
  private lastVisualKeySignature = '';

  private schedulerTimer: number | null = null;
  private visualRafId: number | null = null;
  private disposed = false;

  constructor(
    engine: PianoAudioEngine,
    onActiveKeysChange: (midis: number[]) => void
  ) {
    this.engine = engine;
    this.onActiveKeysChange = onActiveKeysChange;
  }

  getSnapshot(): SequencerSnapshot {
    return this.snapshot;
  }

  subscribe(listener: (snap: SequencerSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(partial: Partial<SequencerSnapshot>, force = true) {
    this.snapshot = { ...this.snapshot, ...partial };
    if (!force) {
      const now = performance.now();
      if (now - this.lastUiEmitMs < UI_EMIT_INTERVAL_MS) {
        return;
      }
      this.lastUiEmitMs = now;
    } else {
      this.lastUiEmitMs = performance.now();
    }
    this.listeners.forEach((fn) => fn(this.snapshot));
  }

  private readClock(): { time: number; isAudioClock: boolean } {
    const audioTime = this.engine.getCurrentTime();
    const state = this.engine.getContextState();
    if (audioTime !== null && state === 'running') {
      return { time: audioTime, isAudioClock: true };
    }
    return { time: performance.now() / 1000, isAudioClock: false };
  }

  private getElapsedSeconds(): number {
    const { time, isAudioClock } = this.readClock();
    // Re-anchor smoothly if the browser transitions AudioContext from suspended to running mid-song
    if (isAudioClock !== this.usingAudioClock) {
      const currentElapsed = this.pauseOffsetSeconds;
      this.usingAudioClock = isAudioClock;
      this.songStartClock = time - currentElapsed;
    }
    const elapsed = Math.max(0, time - this.songStartClock);
    this.pauseOffsetSeconds = elapsed;
    return elapsed;
  }

  private setVisualKeys(midis: number[]) {
    const sig = midis.join(',');
    if (sig === this.lastVisualKeySignature) {
      return;
    }
    this.lastVisualKeySignature = sig;
    this.onActiveKeysChange(midis);
  }

  private clearLoops() {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.visualRafId !== null) {
      window.cancelAnimationFrame(this.visualRafId);
      this.visualRafId = null;
    }
  }

  async play(pieceId: string): Promise<void> {
    if (this.disposed) {
      return;
    }
    const target = getMusicPieceById(pieceId);
    if (!target) {
      return;
    }

    // Resume the same paused piece seamlessly
    if (this.snapshot.status === 'paused' && this.snapshot.pieceId === target.id && this.piece) {
      await this.resume();
      return;
    }

    // Ignore redundant click if this exact piece is already loading or playing
    if (
      (this.snapshot.status === 'playing' || this.snapshot.status === 'loading') &&
      this.snapshot.pieceId === target.id
    ) {
      return;
    }

    // Cleanly stop any previous track first
    this.stopInternal(false);
    const token = ++this.sessionToken;

    this.piece = target;
    this.visualSpans = buildVisualNoteSpans(target.notes);
    this.nextNoteIndex = 0;
    this.pauseOffsetSeconds = 0;

    void this.engine.resume();

    // Ensure full authentic Yamaha C5 samples are loaded before starting playback
    const audioSnap = this.engine.getSnapshot();
    if (audioSnap.status !== 'ready') {
      this.emit({
        status: 'loading',
        pieceId: target.id,
        currentTime: 0,
        duration: target.duration,
        errorMessage: null,
      });

      await this.engine.load();

      if (this.disposed || token !== this.sessionToken) {
        return;
      }

      const postLoadSnap = this.engine.getSnapshot();
      if (postLoadSnap.status === 'error' && !postLoadSnap.coreReady) {
        this.emit({
          status: 'idle',
          pieceId: null,
          currentTime: 0,
          duration: 0,
          errorMessage: postLoadSnap.errorMessage ?? '無法載入鋼琴音源，請重試。',
        });
        this.piece = null;
        this.visualSpans = [];
        return;
      }
    }

    if (this.disposed || token !== this.sessionToken) {
      return;
    }

    await this.engine.resume();
    if (this.disposed || token !== this.sessionToken) {
      return;
    }

    this.beginClockFromOffset(target, 0);
  }

  async resume(): Promise<void> {
    if (this.disposed || this.snapshot.status !== 'paused' || !this.piece) {
      return;
    }
    const token = ++this.sessionToken;
    await this.engine.resume();
    if (this.disposed || token !== this.sessionToken || !this.piece) {
      return;
    }

    // Recompute nextNoteIndex from the saved offset so no past notes replay
    const offset = this.pauseOffsetSeconds;
    let idx = 0;
    while (idx < this.piece.notes.length && this.piece.notes[idx].startTime < offset) {
      idx++;
    }
    this.nextNoteIndex = idx;
    this.beginClockFromOffset(this.piece, offset);
  }

  pause(): void {
    if (this.snapshot.status !== 'playing' || !this.piece) {
      return;
    }
    this.sessionToken += 1;
    const elapsed = Math.min(this.piece.duration, this.getElapsedSeconds());
    this.pauseOffsetSeconds = elapsed;
    this.clearLoops();
    this.engine.stopScheduledVoices();
    this.setVisualKeys([]);
    this.emit({
      status: 'paused',
      currentTime: elapsed,
    });
  }

  stop(): void {
    if (
      this.snapshot.status === 'idle' &&
      this.snapshot.pieceId === null &&
      this.snapshot.errorMessage === null
    ) {
      return;
    }
    this.stopInternal(true);
  }

  private stopInternal(emitIdle: boolean) {
    this.sessionToken += 1;
    this.clearLoops();
    this.engine.stopScheduledVoices();
    this.piece = null;
    this.visualSpans = [];
    this.nextNoteIndex = 0;
    this.pauseOffsetSeconds = 0;
    this.setVisualKeys([]);
    if (emitIdle) {
      this.emit({
        status: 'idle',
        pieceId: null,
        currentTime: 0,
        duration: 0,
        errorMessage: null,
      });
    }
  }

  private beginClockFromOffset(piece: MusicPiece, offsetSeconds: number) {
    this.clearLoops();
    const { time, isAudioClock } = this.readClock();
    this.usingAudioClock = isAudioClock;
    this.songStartClock = time - offsetSeconds + (offsetSeconds === 0 ? START_LEAD_SECONDS : 0);
    this.pauseOffsetSeconds = offsetSeconds;

    this.emit({
      status: 'playing',
      pieceId: piece.id,
      currentTime: offsetSeconds,
      duration: piece.duration,
      errorMessage: null,
    });

    // Run an immediate schedule pass so the first chord lands with minimal latency
    this.scheduleLookahead();
    this.schedulerTimer = window.setInterval(() => {
      this.scheduleLookahead();
    }, LOOKAHEAD_INTERVAL_MS);

    const tickVisual = () => {
      if (this.disposed || this.snapshot.status !== 'playing' || !this.piece) {
        return;
      }
      const elapsed = this.getElapsedSeconds();
      if (elapsed >= this.piece.duration + END_TAIL_SECONDS) {
        this.stopInternal(true);
        return;
      }

      const activeMidis = getVisualActiveMidisAtTime(this.visualSpans, elapsed);
      this.setVisualKeys(activeMidis);
      this.emit({ currentTime: Math.min(this.piece.duration, elapsed) }, false);

      this.visualRafId = window.requestAnimationFrame(tickVisual);
    };

    this.visualRafId = window.requestAnimationFrame(tickVisual);
  }

  private scheduleLookahead() {
    if (this.disposed || this.snapshot.status !== 'playing' || !this.piece) {
      return;
    }

    const { time: clockNow, isAudioClock } = this.readClock();
    if (isAudioClock !== this.usingAudioClock) {
      this.usingAudioClock = isAudioClock;
      this.songStartClock = clockNow - this.pauseOffsetSeconds;
    }

    const windowEnd = clockNow - this.songStartClock + SCHEDULE_AHEAD_SECONDS;
    const dueIndices = collectDueNoteIndices(
      this.piece.notes,
      this.nextNoteIndex,
      windowEnd
    );

    if (dueIndices.length === 0) {
      return;
    }

    const audioNow = this.engine.getCurrentTime();
    for (let i = 0; i < dueIndices.length; i++) {
      const idx = dueIndices[i];
      const note = this.piece.notes[idx];
      if (isAudioClock && audioNow !== null) {
        const scheduledAudioTime = this.songStartClock + note.startTime;
        // Skip stale notes that fell far behind during tab throttling
        if (scheduledAudioTime >= audioNow - 0.08) {
          this.engine.scheduleNote(
            note.midi,
            note.velocity,
            scheduledAudioTime,
            note.duration
          );
        }
      }
      this.nextNoteIndex = idx + 1;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.stopInternal(false);
    this.listeners.clear();
  }
}
