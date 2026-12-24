import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Info,
  ListMusic,
  Music,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import type { AudioEngineSnapshot } from '../audio/pianoAudioEngine';
import type { SequencerSnapshot } from '../audio/pianoSequencer';
import type { PianoCatalogEntry } from '../data/pianos';
import {
  CAMERA_PRESET_ORDER,
  type CameraPresetId,
} from '../scene/pianoConfig';
import { MusicLibraryPanel } from './MusicLibraryPanel';
import { PianoInfoPanel } from './PianoInfoPanel';
import { PlayControlsPanel } from './PlayControlsPanel';

interface ShowcaseHUDProps {
  piano: PianoCatalogEntry;
  activePreset: CameraPresetId;
  autoRotate: boolean;
  controlsExpanded: boolean;
  playMode: boolean;
  playPanelOpen: boolean;
  musicLibraryOpen: boolean;
  infoPanelOpen: boolean;
  playback: SequencerSnapshot;
  audio: AudioEngineSnapshot;
  volume: number;
  muted: boolean;
  activeMidis: number[];
  onBackToGallery: () => void;
  onSelectPreset: (preset: CameraPresetId) => void;
  onToggleAutoRotate: () => void;
  onResetView: () => void;
  onToggleControls: () => void;
  onTogglePlayMode: () => void;
  onTogglePlayPanel: () => void;
  onToggleMusicLibrary: () => void;
  onToggleInfoPanel: () => void;
  onPlayPiece: (pieceId: string) => void;
  onPausePiece: () => void;
  onStopPiece: () => void;
  onVolumeChange: (value: number) => void;
  onToggleMute: () => void;
  onRetryAudio: () => void;
}

/**
 * Editorial luxury overlay:
 *  - Minimal top-left title lockup (no pills, no dots, no clutter)
 *  - Single collapsible bottom-center control dock using solid rgba surface (no backdrop-filter over WebGL)
 */
export function ShowcaseHUD({
  piano,
  activePreset,
  autoRotate,
  controlsExpanded,
  playMode,
  playPanelOpen,
  musicLibraryOpen,
  infoPanelOpen,
  playback,
  audio,
  volume,
  muted,
  activeMidis,
  onBackToGallery,
  onSelectPreset,
  onToggleAutoRotate,
  onResetView,
  onToggleControls,
  onTogglePlayMode,
  onTogglePlayPanel,
  onToggleMusicLibrary,
  onToggleInfoPanel,
  onPlayPiece,
  onPausePiece,
  onStopPiece,
  onVolumeChange,
  onToggleMute,
  onRetryAudio,
}: ShowcaseHUDProps) {
  const isAutoPlaying = playback.status === 'playing' || playback.status === 'loading';
  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* Top-left editorial navigation & active piano title */}
      <header className="flex w-full flex-col items-start bg-gradient-to-b from-[#09090b]/78 via-[#09090b]/30 to-transparent px-5 pb-8 pt-5 sm:px-10 sm:pb-10 sm:pt-8">
        <button
          type="button"
          onClick={onBackToGallery}
          aria-label="返回鋼琴收藏館首頁"
          className="pointer-events-auto inline-flex min-h-[34px] items-center gap-1.5 border border-white/14 bg-[rgba(14,14,17,0.88)] px-3 text-[11px] font-medium tracking-[0.12em] text-[#d6cfc2] transition-colors hover:border-[#c8a96a]/60 hover:text-[#f4efe6] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a]"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#c8a96a]" aria-hidden="true" />
          <span>返回收藏館</span>
        </button>

        <p className="mt-4 text-[11px] font-medium tracking-[0.34em] text-[#c8a96a]">
          PIANO COLLECTION
        </p>
        <h1 className="mt-1.5 font-[family-name:var(--font-display)] text-[clamp(1.75rem,3.4vw,2.75rem)] font-normal leading-[1.08] tracking-[0.02em] text-[#f4efe6] [text-wrap:balance]">
          {piano.fullName}
        </h1>
        <p className="mt-1.5 hidden text-xs tracking-[0.06em] text-[#9b958a] sm:block">
          {piano.subtitle}
        </p>
      </header>

      {/* Bottom-center unified collapsible control dock with soft scrim for crisp caption legibility */}
      <div className="relative flex flex-col items-center bg-gradient-to-t from-[#09090b]/82 via-[#09090b]/30 to-transparent px-3 pb-4 pt-10 sm:px-6 sm:pb-6 sm:pt-12">
        <div
          className={`flex w-fit max-w-[min(1040px,96vw)] flex-col items-center transition-transform duration-300 ease-out ${
            controlsExpanded ? 'translate-y-0' : 'translate-y-[calc(100%-30px)]'
          }`}
        >
          {/* Quiet collapse / expand tab anchored cleanly at the top of the unified dock */}
          <button
            type="button"
            onClick={onToggleControls}
            aria-expanded={controlsExpanded}
            aria-label={controlsExpanded ? '隱藏控制列' : '顯示控制列'}
            className="pointer-events-auto inline-flex h-[30px] items-center gap-1.5 border border-b-0 border-white/12 bg-[rgba(14,14,17,0.94)] px-4 text-[11px] font-medium tracking-[0.12em] text-[#b8b1a5] transition-colors hover:text-[#f4efe6] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a]"
          >
            {controlsExpanded ? (
              <>
                <ChevronDown className="h-3 w-3" aria-hidden="true" />
                <span className="whitespace-nowrap">隱藏控制列</span>
              </>
            ) : (
              <>
                <ChevronUp className="h-3 w-3" aria-hidden="true" />
                <span className="whitespace-nowrap">顯示控制列</span>
              </>
            )}
          </button>

          {/* Toggleable Info, Music Library, or Playing Controls panel seamlessly stacked directly above the main control strip */}
          {controlsExpanded && (
            <>
              <PianoInfoPanel
                visible={infoPanelOpen}
                piano={piano}
                onClose={onToggleInfoPanel}
              />
              <MusicLibraryPanel
                visible={musicLibraryOpen}
                playback={playback}
                audio={audio}
                volume={volume}
                muted={muted}
                onPlayPiece={onPlayPiece}
                onPausePiece={onPausePiece}
                onStopPiece={onStopPiece}
                onVolumeChange={onVolumeChange}
                onToggleMute={onToggleMute}
                onRetryAudio={onRetryAudio}
              />
              <PlayControlsPanel
                visible={playPanelOpen}
                keyCount={piano.keyCount}
                audio={audio}
                volume={volume}
                muted={muted}
                activeMidis={activeMidis}
                onVolumeChange={onVolumeChange}
                onToggleMute={onToggleMute}
                onRetryAudio={onRetryAudio}
              />
            </>
          )}

          {/* Compact horizontal control strip (solid rgba, zero backdrop-filter) */}
          <nav
            aria-label="視角與演奏控制"
            className="pointer-events-auto flex w-auto max-w-full flex-wrap items-center justify-center gap-1 border border-white/12 bg-[rgba(14,14,17,0.92)] p-1.5 sm:flex-nowrap sm:gap-1.5 sm:px-2.5 sm:py-2"
          >
            {/* Play mode & audio panel toggle */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-pressed={playMode}
                onClick={onTogglePlayMode}
                className={`inline-flex min-h-[38px] whitespace-nowrap shrink-0 items-center gap-1.5 border px-3 text-xs font-medium tracking-[0.08em] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a] sm:min-h-[40px] sm:px-4 ${
                  playMode
                    ? 'border-[#c8a96a]/80 bg-[#c8a96a]/22 text-[#f4efe6]'
                    : 'border-[#c8a96a]/40 bg-[#c8a96a]/8 text-[#dfc287] hover:border-[#c8a96a]/70 hover:bg-[#c8a96a]/16'
                }`}
              >
                <Music className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{playMode ? '演奏模式中' : '演奏模式'}</span>
              </button>

              <button
                type="button"
                aria-expanded={musicLibraryOpen}
                aria-label={musicLibraryOpen ? '收合內建樂曲' : '開啟內建樂曲'}
                onClick={onToggleMusicLibrary}
                className={`inline-flex min-h-[38px] whitespace-nowrap shrink-0 items-center gap-1.5 border px-3 text-xs font-medium tracking-[0.06em] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a] sm:min-h-[40px] sm:px-3.5 ${
                  musicLibraryOpen || isAutoPlaying
                    ? 'border-[#c8a96a]/70 bg-[#c8a96a]/18 text-[#f4efe6]'
                    : 'border-white/12 bg-white/[0.02] text-[#d6cfc2] hover:border-[#c8a96a]/55 hover:text-[#f4efe6]'
                }`}
              >
                <ListMusic className="h-3.5 w-3.5 text-[#c8a96a]" aria-hidden="true" />
                <span>內建樂曲</span>
              </button>

              <button
                type="button"
                aria-expanded={playPanelOpen}
                aria-label={playPanelOpen ? '收合音源面板' : '展開音源面板'}
                onClick={onTogglePlayPanel}
                className={`inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center border px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a] sm:min-h-[40px] sm:min-w-[40px] ${
                  playPanelOpen
                    ? 'border-[#c8a96a]/55 bg-[#c8a96a]/14 text-[#dfc287]'
                    : 'border-white/10 text-[#9b958a] hover:bg-white/[0.04] hover:text-[#f4efe6]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                aria-expanded={infoPanelOpen}
                aria-label={infoPanelOpen ? '收合型號資訊' : '查看型號資訊'}
                onClick={onToggleInfoPanel}
                className={`inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center border px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a] sm:min-h-[40px] sm:min-w-[40px] ${
                  infoPanelOpen
                    ? 'border-[#c8a96a]/55 bg-[#c8a96a]/14 text-[#dfc287]'
                    : 'border-white/10 text-[#9b958a] hover:bg-white/[0.04] hover:text-[#f4efe6]'
                }`}
              >
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div
              className="hidden h-5 w-px bg-white/12 sm:block"
              aria-hidden="true"
            />

            {/* Camera view buttons */}
            <div className="flex items-center gap-0.5 sm:gap-1">
              {CAMERA_PRESET_ORDER.map((presetId) => {
                const preset = piano.cameraPresets[presetId];
                const active = activePreset === presetId;
                return (
                  <button
                    key={presetId}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectPreset(presetId)}
                    className={`min-h-[38px] whitespace-nowrap shrink-0 px-2.5 text-xs tracking-[0.06em] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a] sm:min-h-[40px] sm:px-3.5 ${
                      active
                        ? 'border border-[#c8a96a]/60 bg-[#c8a96a]/14 text-[#f4efe6]'
                        : 'border border-transparent text-[#9b958a] hover:bg-white/[0.04] hover:text-[#f4efe6]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div
              className="hidden h-5 w-px bg-white/12 sm:block"
              aria-hidden="true"
            />

            {/* Auto-rotate toggle & Reset View action */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-pressed={autoRotate}
                aria-label={autoRotate ? '暫停自動旋轉' : '開啟自動旋轉'}
                onClick={onToggleAutoRotate}
                className={`inline-flex min-h-[38px] whitespace-nowrap shrink-0 items-center gap-1.5 border px-2.5 text-xs tracking-[0.06em] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a] sm:min-h-[40px] sm:px-3 ${
                  autoRotate
                    ? 'border-[#c8a96a]/45 text-[#dfc287] hover:bg-[#c8a96a]/12'
                    : 'border-transparent text-[#9b958a] hover:bg-white/[0.04] hover:text-[#f4efe6]'
                }`}
              >
                {autoRotate ? (
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden md:inline">{autoRotate ? '自動旋轉中' : '自動旋轉'}</span>
              </button>

              <button
                type="button"
                onClick={onResetView}
                aria-label="重置視角"
                className="inline-flex min-h-[38px] whitespace-nowrap shrink-0 items-center gap-1.5 border border-white/16 bg-white/[0.04] px-3 text-xs font-medium tracking-[0.08em] text-[#f4efe6] transition-colors hover:border-[#c8a96a]/65 hover:bg-[#c8a96a]/15 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a] sm:min-h-[40px] sm:px-3.5"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#c8a96a]" aria-hidden="true" />
                <span>重置視角</span>
              </button>
            </div>
          </nav>
        </div>

        {/* Quiet unobtrusive interaction guide on desktop */}
        {controlsExpanded && (
          <p className="mt-2.5 hidden text-[11px] tracking-[0.12em] text-[#9b958a]/85 sm:block">
            {isAutoPlaying
              ? '內建樂曲自動演奏中 · 可拖曳旋轉或切換視角 · 點擊 Stop 結束演奏'
              : playMode
                ? piano.keyCount === 97
                  ? '點擊 3D 琴鍵（含左側 9 顆 C0–G#0 黑面低音擴展鍵）或按 A–L / W E T Y U 演奏 · R 重置視角'
                  : '點擊 3D 琴鍵或按 A–L / W E T Y U 演奏 · 空白處拖曳旋轉視角 · R 重置視角'
                : piano.keyCount === 97
                  ? '拖曳旋轉 · 滾輪縮放 · 點擊 97 鍵（含 C0–G#0 低音擴展）試音 · R 重置視角 · H 隱藏控制列'
                  : '拖曳旋轉 · 滾輪縮放 · 點擊琴鍵試音 · R 重置視角 · H 隱藏控制列'}
          </p>
        )}
      </div>
    </div>
  );
}
