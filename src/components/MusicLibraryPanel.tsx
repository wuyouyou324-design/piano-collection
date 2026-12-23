import { ListMusic, Pause, Play, RotateCw, Square, Volume2, VolumeX } from 'lucide-react';
import { formatPlaybackTime, MUSIC_LIBRARY } from '../audio/musicLibrary';
import type { AudioEngineSnapshot } from '../audio/pianoAudioEngine';
import type { SequencerSnapshot } from '../audio/pianoSequencer';

interface MusicLibraryPanelProps {
  visible: boolean;
  playback: SequencerSnapshot;
  audio: AudioEngineSnapshot;
  volume: number;
  muted: boolean;
  onPlayPiece: (pieceId: string) => void;
  onPausePiece: () => void;
  onStopPiece: () => void;
  onVolumeChange: (value: number) => void;
  onToggleMute: () => void;
  onRetryAudio: () => void;
}

/**
 * Refined dark-obsidian & champagne-gold built-in repertoire panel anchored cleanly
 * inside the bottom dock. Solid rgba surface (no backdrop-filter over WebGL),
 * hairline dividers, unboxed typographic metadata, and zero pulsing indicators.
 */
export function MusicLibraryPanel({
  visible,
  playback,
  audio,
  volume,
  muted,
  onPlayPiece,
  onPausePiece,
  onStopPiece,
  onVolumeChange,
  onToggleMute,
  onRetryAudio,
}: MusicLibraryPanelProps) {
  if (!visible) {
    return null;
  }

  const volumePercent = muted ? 0 : Math.round(volume * 100);
  const progressRatio =
    playback.duration > 0
      ? Math.max(0, Math.min(1, playback.currentTime / playback.duration))
      : 0;

  return (
    <section
      aria-label="Music Library 內建樂曲"
      data-testid="music-library-panel"
      className="pointer-events-auto w-full border border-b-0 border-white/12 bg-[rgba(14,14,17,0.95)] px-3.5 py-3 text-[#f4efe6] sm:px-5 sm:py-3.5"
    >
      {/* Panel header: bilingual title, subtle playback status, and shared volume control */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <ListMusic className="h-3.5 w-3.5 shrink-0 self-center text-[#c8a96a]" aria-hidden="true" />
          <h2 className="font-[family-name:var(--font-display)] text-lg font-normal tracking-[0.04em] text-[#f4efe6] whitespace-nowrap">
            Music Library
          </h2>
          <span className="text-xs tracking-[0.12em] text-[#9b958a] whitespace-nowrap">
            內建樂曲
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {playback.status === 'loading' && (
            <span className="text-[11px] tabular-nums tracking-[0.06em] text-[#dfc287]">
              載入音源中 {audio.progress}%
            </span>
          )}

          {(playback.status === 'playing' || playback.status === 'paused') && (
            <span
              className="font-mono text-[11px] tabular-nums tracking-[0.08em] text-[#dfc287]"
              data-testid="playback-time-readout"
            >
              {formatPlaybackTime(playback.currentTime)} / {formatPlaybackTime(playback.duration)}
            </span>
          )}

          {/* Shared system volume control (reuses existing App volume/mute state) */}
          <div className="hidden sm:flex items-center gap-2 border-l border-white/10 pl-3">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? '取消靜音' : '靜音'}
              aria-pressed={muted}
              className="inline-flex h-7 w-7 items-center justify-center border border-white/12 bg-white/[0.03] text-[#d6cfc2] transition-colors hover:border-[#c8a96a]/50 hover:text-[#f4efe6] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a]"
            >
              {muted || volumePercent === 0 ? (
                <VolumeX className="h-3.5 w-3.5 text-[#9b958a]" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-[#c8a96a]" aria-hidden="true" />
              )}
            </button>
            <label className="sr-only" htmlFor="library-volume-slider">
              音量控制
            </label>
            <input
              id="library-volume-slider"
              type="range"
              min={0}
              max={100}
              step={1}
              value={volumePercent}
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              className="h-1 w-20 cursor-pointer appearance-none bg-white/16 accent-[#c8a96a] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a]"
            />
            <span className="w-8 text-right text-[11px] tabular-nums text-[#9b958a]">
              {volumePercent}%
            </span>
          </div>
        </div>
      </div>

      {/* Inline error notice when audio assets fail to load */}
      {playback.errorMessage && (
        <div
          role="alert"
          className="mt-2.5 flex items-center justify-between gap-3 border border-[#e08b79]/35 bg-[#e08b79]/8 px-3 py-2 text-xs text-[#e8a898]"
        >
          <span className="truncate">{playback.errorMessage}</span>
          <button
            type="button"
            onClick={onRetryAudio}
            className="inline-flex min-h-[28px] shrink-0 items-center gap-1 border border-[#c8a96a]/50 bg-[#c8a96a]/12 px-2.5 text-[11px] font-medium tracking-[0.08em] text-[#f4efe6] transition-colors hover:bg-[#c8a96a]/22 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a]"
          >
            <RotateCw className="h-3 w-3" aria-hidden="true" />
            <span>重試</span>
          </button>
        </div>
      )}

      {/* Repertoire rows separated cleanly by hairline dividers */}
      <ul className="divide-y divide-white/10" role="list">
        {MUSIC_LIBRARY.map((piece, index) => {
          const isCurrent = playback.pieceId === piece.id;
          const isPlaying = isCurrent && playback.status === 'playing';
          const isPaused = isCurrent && playback.status === 'paused';
          const isLoading = isCurrent && playback.status === 'loading';
          const canPause = isPlaying;
          const canStop = isPlaying || isPaused || isLoading;

          return (
            <li
              key={piece.id}
              data-piece-id={piece.id}
              data-piece-active={String(isCurrent)}
              className="py-2.5 first:pt-2.5 last:pb-0.5"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                {/* Piece title & restrained unboxed metadata */}
                <div className="flex min-w-0 items-baseline gap-2.5">
                  <span className="font-mono text-[11px] tabular-nums text-[#8a847a] shrink-0">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span
                        className={`font-[family-name:var(--font-display)] text-[17px] leading-tight tracking-[0.02em] transition-colors ${
                          isCurrent ? 'text-[#dfc287]' : 'text-[#f4efe6]'
                        }`}
                      >
                        {piece.titleEn}
                      </span>
                      <span className="text-xs tracking-[0.08em] text-[#b8b1a5]">
                        {piece.titleZh}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] tracking-[0.04em] text-[#8a847a] tabular-nums">
                      <span>{piece.composer}</span>
                      <span aria-hidden="true" className="mx-1.5 text-white/20">
                        ·
                      </span>
                      <span>{formatPlaybackTime(piece.duration)}</span>
                      {isPlaying && (
                        <>
                          <span aria-hidden="true" className="mx-1.5 text-white/20">
                            ·
                          </span>
                          <span className="text-[#dfc287]">演奏中</span>
                        </>
                      )}
                      {isPaused && (
                        <>
                          <span aria-hidden="true" className="mx-1.5 text-white/20">
                            ·
                          </span>
                          <span className="text-[#c8a96a]">已暫停</span>
                        </>
                      )}
                      {isLoading && (
                        <>
                          <span aria-hidden="true" className="mx-1.5 text-white/20">
                            ·
                          </span>
                          <span className="text-[#dfc287]">準備中</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {/* Transport controls: Play / Pause / Stop */}
                <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => onPlayPiece(piece.id)}
                    aria-label={
                      isPaused
                        ? `繼續播放 ${piece.titleEn} ${piece.titleZh}`
                        : `播放 ${piece.titleEn} ${piece.titleZh}`
                    }
                    className={`inline-flex min-h-[34px] items-center gap-1.5 border px-3 text-[11px] font-medium tracking-[0.08em] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a] ${
                      isPlaying || isLoading
                        ? 'border-[#c8a96a]/75 bg-[#c8a96a]/20 text-[#f4efe6]'
                        : 'border-[#c8a96a]/45 bg-[#c8a96a]/8 text-[#dfc287] hover:border-[#c8a96a]/80 hover:bg-[#c8a96a]/16'
                    }`}
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>Play</span>
                  </button>

                  <button
                    type="button"
                    onClick={onPausePiece}
                    disabled={!canPause}
                    aria-label={`暫停 ${piece.titleEn} ${piece.titleZh}`}
                    className="inline-flex min-h-[34px] items-center gap-1.5 border border-white/14 bg-white/[0.03] px-3 text-[11px] font-medium tracking-[0.08em] text-[#e8e1d5] whitespace-nowrap shrink-0 transition-colors hover:border-[#c8a96a]/55 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a] disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-transparent disabled:text-[#736d63]"
                  >
                    <Pause className="h-3 w-3" aria-hidden="true" />
                    <span>Pause</span>
                  </button>

                  <button
                    type="button"
                    onClick={onStopPiece}
                    disabled={!canStop}
                    aria-label={`停止 ${piece.titleEn} ${piece.titleZh}`}
                    className="inline-flex min-h-[34px] items-center gap-1.5 border border-white/14 bg-white/[0.03] px-3 text-[11px] font-medium tracking-[0.08em] text-[#e8e1d5] whitespace-nowrap shrink-0 transition-colors hover:border-[#c8a96a]/55 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a] disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-transparent disabled:text-[#736d63]"
                  >
                    <Square className="h-2.5 w-2.5" aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                </div>
              </div>

              {/* Ultra-thin gold progress hairline for the active track (compositor scaleX only) */}
              {isCurrent && (playback.status === 'playing' || playback.status === 'paused' || playback.status === 'loading') && (
                <div className="mt-2 h-px w-full overflow-hidden bg-white/10" aria-hidden="true">
                  <div
                    className={`h-full bg-[#c8a96a] ${progressRatio > 0 && playback.status === 'playing' ? 'transition-transform duration-100 ease-linear' : ''}`}
                    style={{
                      transform: `scaleX(${playback.status === 'loading' ? Math.max(0.04, audio.progress / 100) : progressRatio})`,
                      transformOrigin: 'left center',
                    }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
