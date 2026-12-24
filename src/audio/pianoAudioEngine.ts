import {
  type AudioStatus,
  computeReleaseSeconds,
  computeStereoPan,
  PIANO_AUDIO_BASE_URL,
  SAMPLE_ZONES,
  selectNearestSampleZone,
  semitoneToPlaybackRate,
  volumeToGain,
  type SampleZone,
} from './pianoSamples';

export interface AudioEngineSnapshot {
  status: AudioStatus;
  progress: number;
  coreReady: boolean;
  errorMessage: string | null;
}

interface ActiveVoice {
  midi: number;
  source: AudioBufferSourceNode;
  gain: GainNode;
  startedAt: number;
  releaseAt?: number;
  releasing: boolean;
  cleanupTimer: number | null;
}

const MAX_POLYPHONY = 24;
const MAX_SCHEDULED_VOICES = 32;

/**
 * Generate a short, subtle dark-concert-hall impulse response procedurally so the
 * Salamander grand piano samples bloom with natural acoustic warmth without loading extra files.
 */
function createConcertHallImpulse(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const duration = 1.65;
  const length = Math.floor(sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let seed = ch === 0 ? 133791 : 842173;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      const t = i / length;
      const env = Math.pow(1 - t, 3.2) * (1 - Math.exp(-i / (sampleRate * 0.012)));
      data[i] = white * env * 0.42;
    }
  }
  return impulse;
}

/**
 * Polyphonic Web Audio API engine using licensed CC-BY 3.0 Salamander Grand Piano (Yamaha C5)
 * MP3 samples with progressive prioritized loading, AudioContext user-gesture unlocking,
 * natural damper release envelopes, and safe voice limiting.
 */
export class PianoAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loadedIds = new Set<string>();
  private readonly activeVoices = new Map<number, ActiveVoice>();
  private readonly scheduledVoices = new Set<ActiveVoice>();
  private readonly listeners = new Set<(snap: AudioEngineSnapshot) => void>();

  private loadPromise: Promise<void> | null = null;
  private baseUrl: string;
  private volume = 0.78;
  private muted = false;
  private disposed = false;

  private snapshot: AudioEngineSnapshot = {
    status: 'idle',
    progress: 0,
    coreReady: false,
    errorMessage: null,
  };

  constructor(baseUrl: string = PIANO_AUDIO_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  getSnapshot(): AudioEngineSnapshot {
    return this.snapshot;
  }

  subscribe(listener: (snap: AudioEngineSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(partial: Partial<AudioEngineSnapshot>) {
    this.snapshot = { ...this.snapshot, ...partial };
    this.listeners.forEach((fn) => fn(this.snapshot));
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed || typeof window === 'undefined') {
      return null;
    }
    if (this.ctx) {
      return this.ctx;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.emit({
        status: 'error',
        errorMessage: '目前瀏覽器不支援 Web Audio 音訊引擎。',
      });
      return null;
    }

    const ctx = new AudioCtx();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.22;

    const masterGain = ctx.createGain();
    masterGain.gain.value = volumeToGain(this.volume, this.muted);

    const convolver = ctx.createConvolver();
    convolver.buffer = createConcertHallImpulse(ctx);

    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.19;

    // Dry + subtle hall tail routed through soft safety compressor -> master gain -> output
    compressor.connect(masterGain);
    reverbSend.connect(convolver);
    convolver.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.ctx = ctx;
    this.compressor = compressor;
    this.masterGain = masterGain;
    this.convolver = convolver;
    this.reverbSend = reverbSend;
    return ctx;
  }

  async resume(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Browsers may block resume outside a direct gesture; subsequent gestures retry cleanly.
      }
    }
  }

  setVolume(volume: number, muted: boolean): void {
    this.volume = volume;
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const target = volumeToGain(volume, muted);
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
  }

  getCurrentTime(): number | null {
    return this.ctx ? this.ctx.currentTime : null;
  }

  getContextState(): AudioContextState | null {
    return this.ctx ? this.ctx.state : null;
  }

  setBaseUrl(url: string): void {
    this.baseUrl = url;
  }

  load(forceRetry = false): Promise<void> {
    if (this.disposed) {
      return Promise.resolve();
    }
    if (forceRetry) {
      this.loadPromise = null;
      this.buffers.clear();
      this.loadedIds.clear();
      this.emit({ status: 'idle', progress: 0, coreReady: false, errorMessage: null });
    }
    if (this.snapshot.status === 'ready') {
      return Promise.resolve();
    }
    if (this.loadPromise) {
      return this.loadPromise;
    }

    const ctx = this.ensureContext();
    if (!ctx) {
      return Promise.resolve();
    }

    this.emit({ status: 'loading', progress: 4, coreReady: false, errorMessage: null });

    this.loadPromise = this.runProgressiveLoad(ctx).catch((err) => {
      this.loadPromise = null;
      if (!this.disposed) {
        const message =
          err instanceof Error && err.message.trim().length > 0
            ? err.message
            : '無法載入鋼琴音源，請檢查網路連線或稍後重試。';
        this.emit({
          status: 'error',
          errorMessage: message,
        });
      }
    });

    return this.loadPromise;
  }

  private async fetchAndDecodeZone(ctx: AudioContext, zone: SampleZone): Promise<void> {
    if (this.buffers.has(zone.id)) {
      return;
    }
    const url = `${this.baseUrl}/${zone.file}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`音源檔案載入失敗 (${zone.id} · HTTP ${res.status})`);
    }
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('text/html')) {
      throw new Error(`找不到鋼琴音源檔案 (${zone.file})，請確認音源是否已部署。`);
    }
    const arrayBuffer = await res.arrayBuffer();
    let audioBuffer: AudioBuffer;
    try {
      audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    } catch {
      throw new Error(`音源格式無法解碼 (${zone.file})，請重新載入或更換瀏覽器。`);
    }
    if (this.disposed) {
      return;
    }
    this.buffers.set(zone.id, audioBuffer);
    this.loadedIds.add(zone.id);
  }

  private async runProgressiveLoad(ctx: AudioContext): Promise<void> {
    const total = SAMPLE_ZONES.length;
    const coreZones = SAMPLE_ZONES.filter((z) => z.priority === 0);
    const restZones = SAMPLE_ZONES.filter((z) => z.priority === 1);
    let completed = 0;

    const reportProgress = () => {
      const pct = Math.min(100, Math.round((completed / total) * 100));
      this.emit({ progress: Math.max(4, pct) });
    };

    // Batch 1: Load central playable octave first so playing works almost immediately
    let coreLoadedCount = 0;
    await Promise.all(
      coreZones.map(async (zone) => {
        await this.fetchAndDecodeZone(ctx, zone);
        coreLoadedCount++;
        completed++;
        reportProgress();
      })
    );

    if (this.disposed) {
      return;
    }
    if (coreLoadedCount === 0) {
      throw new Error('無法解碼核心鋼琴音源。');
    }
    this.emit({ coreReady: true });

    // Batch 2: Load remaining octaves in small chunks of 4 to avoid starving the main thread
    const chunkSize = 4;
    let failedRest = 0;
    for (let i = 0; i < restZones.length; i += chunkSize) {
      if (this.disposed) {
        return;
      }
      const chunk = restZones.slice(i, i + chunkSize);
      await Promise.all(
        chunk.map(async (zone) => {
          try {
            await this.fetchAndDecodeZone(ctx, zone);
          } catch {
            failedRest++;
          } finally {
            completed++;
            reportProgress();
          }
        })
      );
    }

    if (this.disposed) {
      return;
    }
    if (failedRest === restZones.length && restZones.length > 0) {
      throw new Error('無法載入完整音域音源，請確認音訊檔案是否存在。');
    }

    this.emit({ status: 'ready', progress: 100, coreReady: true, errorMessage: null });
  }

  playNote(midi: number, velocity = 0.85): boolean {
    if (this.disposed) {
      return false;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor || !this.reverbSend) {
      return false;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (this.loadedIds.size === 0) {
      if (this.snapshot.status === 'idle') {
        void this.load();
      }
      return false;
    }

    const zone = selectNearestSampleZone(midi, SAMPLE_ZONES, this.loadedIds);
    if (!zone) {
      return false;
    }
    const buffer = this.buffers.get(zone.id);
    if (!buffer) {
      return false;
    }

    // Re-trigger same note cleanly by fading out the previous voice immediately
    const existing = this.activeVoices.get(midi);
    if (existing) {
      this.fadeAndStopVoice(existing, 0.045);
      this.activeVoices.delete(midi);
    }

    // Enforce polyphony cap by gently releasing the oldest active voice
    if (this.activeVoices.size >= MAX_POLYPHONY) {
      let oldestKey: number | null = null;
      let oldestTime = Infinity;
      this.activeVoices.forEach((v, k) => {
        if (v.startedAt < oldestTime) {
          oldestTime = v.startedAt;
          oldestKey = k;
        }
      });
      if (oldestKey !== null) {
        const victim = this.activeVoices.get(oldestKey);
        if (victim) {
          this.fadeAndStopVoice(victim, 0.08);
        }
        this.activeVoices.delete(oldestKey);
      }
    }

    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = semitoneToPlaybackRate(midi, zone.midi);

    const noteGain = ctx.createGain();
    const clampedVel = Math.max(0.15, Math.min(1, velocity));
    // Soft register balance: treble slightly clearer, sub-bass/bass full without overwhelming
    const registerScale = Math.max(0.68, 0.72 + ((midi - 21) / 87) * 0.18);
    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.exponentialRampToValueAtTime(clampedVel * registerScale, now + 0.006);

    const panner =
      typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = computeStereoPan(midi);
      source.connect(noteGain);
      noteGain.connect(panner);
      panner.connect(this.compressor);
      panner.connect(this.reverbSend);
    } else {
      source.connect(noteGain);
      noteGain.connect(this.compressor);
      noteGain.connect(this.reverbSend);
    }

    const voice: ActiveVoice = {
      midi,
      source,
      gain: noteGain,
      startedAt: now,
      releasing: false,
      cleanupTimer: null,
    };

    source.onended = () => {
      if (this.activeVoices.get(midi) === voice) {
        this.activeVoices.delete(midi);
      }
      if (voice.cleanupTimer !== null) {
        window.clearTimeout(voice.cleanupTimer);
        voice.cleanupTimer = null;
      }
      try {
        source.disconnect();
        noteGain.disconnect();
        panner?.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
    };

    this.activeVoices.set(midi, voice);
    source.start(now);
    return true;
  }

  /**
   * Schedule a note on the Web Audio hardware timeline using the exact same sample zones,
   * stereo field, register balance, hall reverb, and master volume chain as manual playing.
   */
  scheduleNote(
    midi: number,
    velocity: number,
    startTime: number,
    duration: number
  ): boolean {
    if (this.disposed) {
      return false;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor || !this.reverbSend) {
      return false;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (this.loadedIds.size === 0) {
      return false;
    }

    const zone = selectNearestSampleZone(midi, SAMPLE_ZONES, this.loadedIds);
    if (!zone) {
      return false;
    }
    const buffer = this.buffers.get(zone.id);
    if (!buffer) {
      return false;
    }

    const now = ctx.currentTime;
    const safeStart = Math.max(now, startTime);
    const safeDuration = Math.max(0.06, duration);
    const releaseStart = safeStart + safeDuration;
    const releaseSeconds = Math.min(computeReleaseSeconds(midi), 0.72);
    const releaseEnd = releaseStart + releaseSeconds;

    // Gracefully taper any earlier scheduled voice on the exact same pitch before the re-strike
    this.scheduledVoices.forEach((existing) => {
      if (existing.midi === midi && !existing.releasing && existing.startedAt < safeStart) {
        const taperStart = Math.max(now, safeStart - 0.01);
        const taperEnd = taperStart + 0.035;
        try {
          existing.gain.gain.cancelScheduledValues(taperStart);
          existing.gain.gain.setValueAtTime(Math.max(0.0001, existing.gain.gain.value), taperStart);
          existing.gain.gain.exponentialRampToValueAtTime(0.0001, taperEnd);
          existing.source.stop(taperEnd + 0.02);
        } catch {
          // Older voice may already have finished or been stopped
        }
        existing.releasing = true;
      }
    });

    // Keep scheduled voice count bounded to avoid excessive CPU load on rapid passages
    if (this.scheduledVoices.size >= MAX_SCHEDULED_VOICES) {
      let oldest: ActiveVoice | null = null;
      this.scheduledVoices.forEach((v) => {
        if (!oldest || v.startedAt < oldest.startedAt) {
          oldest = v;
        }
      });
      if (oldest) {
        this.stopSingleScheduledVoice(oldest, now, 0.04);
        this.scheduledVoices.delete(oldest);
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = semitoneToPlaybackRate(midi, zone.midi);

    const noteGain = ctx.createGain();
    const clampedVel = Math.max(0.15, Math.min(1, velocity));
    const registerScale = Math.max(0.68, 0.72 + ((midi - 21) / 87) * 0.18);
    const peakGain = clampedVel * registerScale;

    noteGain.gain.setValueAtTime(0.0001, safeStart);
    noteGain.gain.exponentialRampToValueAtTime(peakGain, safeStart + 0.006);
    noteGain.gain.setValueAtTime(peakGain, releaseStart);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);

    const panner =
      typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = computeStereoPan(midi);
      source.connect(noteGain);
      noteGain.connect(panner);
      panner.connect(this.compressor);
      panner.connect(this.reverbSend);
    } else {
      source.connect(noteGain);
      noteGain.connect(this.compressor);
      noteGain.connect(this.reverbSend);
    }

    const voice: ActiveVoice = {
      midi,
      source,
      gain: noteGain,
      startedAt: safeStart,
      releaseAt: releaseStart,
      releasing: false,
      cleanupTimer: null,
    };

    source.onended = () => {
      this.scheduledVoices.delete(voice);
      if (voice.cleanupTimer !== null) {
        window.clearTimeout(voice.cleanupTimer);
        voice.cleanupTimer = null;
      }
      try {
        source.disconnect();
        noteGain.disconnect();
        panner?.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
    };

    this.scheduledVoices.add(voice);
    try {
      source.start(safeStart);
      source.stop(releaseEnd + 0.04);
    } catch {
      this.scheduledVoices.delete(voice);
      try {
        source.disconnect();
        noteGain.disconnect();
        panner?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      return false;
    }
    return true;
  }

  /**
   * Immediately cancel every queued/playing sequenced note so Pause, Stop, and
   * switching pieces leave zero lingering tones or ghost notes.
   */
  stopScheduledVoices(): void {
    if (!this.ctx) {
      this.scheduledVoices.clear();
      return;
    }
    const now = this.ctx.currentTime;
    this.scheduledVoices.forEach((voice) => {
      this.stopSingleScheduledVoice(voice, now, 0.035);
    });
    this.scheduledVoices.clear();
  }

  private stopSingleScheduledVoice(
    voice: ActiveVoice,
    now: number,
    fadeSeconds: number
  ): void {
    if (voice.cleanupTimer !== null) {
      window.clearTimeout(voice.cleanupTimer);
      voice.cleanupTimer = null;
    }
    voice.releasing = true;

    try {
      if (voice.startedAt > now + 0.002) {
        // Note has not begun sounding yet: cancel silently and stop immediately
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(0.0001, now);
        voice.source.stop(now);
        return;
      }
      const endAt = now + fadeSeconds;
      const gainParam = voice.gain.gain;
      if (typeof gainParam.cancelAndHoldAtTime === 'function') {
        gainParam.cancelAndHoldAtTime(now);
      } else {
        gainParam.cancelScheduledValues(now);
        gainParam.setValueAtTime(Math.max(0.0001, gainParam.value), now);
      }
      gainParam.linearRampToValueAtTime(0.0001, endAt);
      voice.source.stop(endAt + 0.02);
    } catch {
      // Source may have already finished naturally
    }

    voice.cleanupTimer = window.setTimeout(() => {
      try {
        voice.source.stop();
      } catch {
        // Already stopped
      }
    }, (fadeSeconds + 0.08) * 1000);
  }

  stopNote(midi: number): void {
    const voice = this.activeVoices.get(midi);
    if (!voice || voice.releasing) {
      return;
    }
    this.fadeAndStopVoice(voice, computeReleaseSeconds(midi));
    this.activeVoices.delete(midi);
  }

  releaseManualVoices(): void {
    this.activeVoices.forEach((voice) => {
      this.fadeAndStopVoice(voice, 0.25);
    });
    this.activeVoices.clear();
  }

  releaseAll(): void {
    this.releaseManualVoices();
    this.stopScheduledVoices();
  }

  private fadeAndStopVoice(voice: ActiveVoice, releaseSeconds: number): void {
    if (voice.releasing || !this.ctx) {
      return;
    }
    voice.releasing = true;
    const now = this.ctx.currentTime;
    const endAt = now + releaseSeconds;
    try {
      voice.gain.gain.cancelScheduledValues(now);
      const current = Math.max(0.0001, voice.gain.gain.value);
      voice.gain.gain.setValueAtTime(current, now);
      voice.gain.gain.exponentialRampToValueAtTime(0.0001, endAt);
      voice.source.stop(endAt + 0.04);
    } catch {
      // Source may have already finished naturally
    }
    voice.cleanupTimer = window.setTimeout(() => {
      try {
        voice.source.stop();
      } catch {
        // Already stopped
      }
    }, (releaseSeconds + 0.12) * 1000);
  }

  dispose(): void {
    this.disposed = true;
    this.releaseAll();
    this.buffers.clear();
    this.loadedIds.clear();
    this.listeners.clear();
    try {
      this.compressor?.disconnect();
      this.convolver?.disconnect();
      this.reverbSend?.disconnect();
      this.masterGain?.disconnect();
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch {
      // Ignore cleanup errors on unmount
    }
    this.ctx = null;
  }
}
