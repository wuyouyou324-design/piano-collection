import { RotateCw, Volume2, VolumeX } from 'lucide-react';
import type { AudioEngineSnapshot } from '../audio/pianoAudioEngine';
import {
  BLACK_KEY_BINDINGS,
  formatActiveNotes,
  WHITE_KEY_BINDINGS,
} from '../audio/pianoSamples';

interface PlayControlsPanelProps {
  visible: boolean;
  keyCount?: 88 | 97;
  audio: AudioEngineSnapshot;
  volume: number;
  muted: boolean;
  activeMidis: number[];
  onVolumeChange: (value: number) => void;
  onToggleMute: () => void;
  onRetryAudio: () => void;
}

/**
 * Restrained dark-obsidian & champagne-gold playing control panel anchored cleanly
 * above the bottom dock. Uses solid rgba surfaces (zero backdrop-filter over WebGL),
 * unboxed typographic metadata, and zero pulsating dots.
 */
export function PlayControlsPanel({
  visible,
  keyCount = 88,
  audio,
  volume,
  muted,
  activeMidis,
  onVolumeChange,
  onToggleMute,
  onRetryAudio,
}: PlayControlsPanelProps) {
  if (!visible) {
    return null;
  }

  const volumePercent = muted ? 0 : Math.round(volume * 100);
  const activeSet = new Set(activeMidis);
  const chordText = formatActiveNotes(activeMidis);

  const statusText = (() => {
    switch (audio.status) {
      case 'idle':
        return '點擊任意琴鍵或切換演奏模式以載入音源';
      case 'loading':
        return audio.coreReady
          ? `核心音域就緒 · 擴展音色載入中 ${audio.progress}%`
          : `載入鋼琴音源中 · ${audio.progress}%`;
      case 'ready':
        return 'Yamaha C5 採樣音源就緒 · CC BY 3.0';
      case 'error':
        return audio.errorMessage ?? '音源載入失敗，請重試';
    }
  })();

  return (
    <section
      aria-label="鋼琴演奏控制面板"
      className="pointer-events-auto w-full border border-b-0 border-white/12 bg-[rgba(14,14,17,0.94)] px-3.5 py-2.5 text-[#f4efe6] sm:px-5 sm:py-3"
    >
      {/* Row 1: Audio status + volume slider */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 items-center justify-between gap-2.5 sm:justify-start">
          <span
            className={`truncate text-xs tabular-nums tracking-[0.05em] ${
              audio.status === 'error'
                ? 'text-[#e08b79]'
                : audio.status === 'ready'
                  ? 'text-[#dfc287]'
                  : 'text-[#b8b1a5]'
            }`}
            aria-live="polite"
            data-testid="audio-status-text"
          >
            {statusText}
          </span>

          {audio.status === 'error' && (
            <button
              type="button"
              onClick={onRetryAudio}
              className="inline-flex min-h-[30px] shrink-0 items-center gap-1 border border-[#c8a96a]/50 bg-[#c8a96a]/12 px-2.5 text-[11px] font-medium tracking-[0.08em] text-[#f4efe6] transition-colors hover:bg-[#c8a96a]/22 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a]"
            >
              <RotateCw className="h-3 w-3" aria-hidden="true" />
              <span>重試</span>
            </button>
          )}
        </div>

        {/* Volume control */}
        <div className="flex items-center justify-between gap-2.5 sm:justify-end shrink-0">
          <span
            className="font-mono text-[11px] tabular-nums tracking-[0.08em] text-[#dfc287] sm:hidden"
            aria-live="polite"
          >
            {chordText || '點擊 3D 琴鍵演奏'}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? '取消靜音' : '靜音'}
              aria-pressed={muted}
              className="inline-flex h-8 w-8 items-center justify-center border border-white/12 bg-white/[0.03] text-[#d6cfc2] transition-colors hover:border-[#c8a96a]/50 hover:text-[#f4efe6] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a]"
            >
              {muted || volumePercent === 0 ? (
                <VolumeX className="h-3.5 w-3.5 text-[#9b958a]" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-[#c8a96a]" aria-hidden="true" />
              )}
            </button>

            <label className="sr-only" htmlFor="piano-volume-slider">
              音量控制
            </label>
            <input
              id="piano-volume-slider"
              type="range"
              min={0}
              max={100}
              step={1}
              value={volumePercent}
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              className="h-1 w-24 cursor-pointer appearance-none bg-white/16 accent-[#c8a96a] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a] sm:w-32"
            />
            <span
              className="w-9 text-right text-[11px] tabular-nums tracking-[0.06em] text-[#b8b1a5]"
              data-testid="volume-value"
            >
              {volumePercent}%
            </span>
          </div>
        </div>
      </div>

      {/* Subtle progress line only while loading */}
      {audio.status === 'loading' && (
        <div className="mt-2.5 h-px w-full overflow-hidden bg-white/10">
          <div
            className="h-full bg-[#c8a96a] transition-transform duration-300 ease-out"
            style={{
              transform: `scaleX(${Math.max(0.04, audio.progress / 100)})`,
              transformOrigin: 'left center',
            }}
          />
        </div>
      )}

      {/* Row 2: Hairline-separated quiet keyboard mapping guide (desktop + tablet only so mobile stays compact) */}
      <div className="mt-2.5 hidden flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px] tracking-[0.06em] text-[#9b958a] sm:flex">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-[#b8b1a5]">電腦鍵盤</span>
          <span className="inline-flex items-center gap-1">
            <span>白鍵</span>
            <span className="font-mono text-[#e8e1d5]">
              {WHITE_KEY_BINDINGS.map((b, idx) => (
                <span
                  key={b.code}
                  className={
                    activeSet.has(b.midi)
                      ? 'text-[#dfc287] underline underline-offset-4'
                      : undefined
                  }
                >
                  {idx > 0 ? ' ' : ''}
                  {b.keyLabel}
                </span>
              ))}
            </span>
            <span className="text-[#8a847a]">(C4–D5)</span>
          </span>
          <span aria-hidden="true" className="text-white/20">
            ·
          </span>
          <span className="inline-flex items-center gap-1">
            <span>黑鍵</span>
            <span className="font-mono text-[#e8e1d5]">
              {BLACK_KEY_BINDINGS.map((b, idx) => (
                <span
                  key={b.code}
                  className={
                    activeSet.has(b.midi)
                      ? 'text-[#dfc287] underline underline-offset-4'
                      : undefined
                  }
                >
                  {idx > 0 ? ' ' : ''}
                  {b.keyLabel}
                </span>
              ))}
            </span>
          </span>
        </div>

        <span
          className="min-h-[16px] font-mono text-[11px] tabular-nums tracking-[0.08em] text-[#dfc287]"
          aria-live="polite"
          data-testid="active-notes-readout"
        >
          {chordText ||
            (keyCount === 97
              ? '97 鍵 C0–G#0 低音擴展可直接點擊 3D 演奏'
              : '直接點擊 3D 琴鍵亦可演奏')}
        </span>
      </div>
    </section>
  );
}
