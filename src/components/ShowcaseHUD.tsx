import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';
import {
  CAMERA_PRESET_ORDER,
  CAMERA_PRESETS,
  type CameraPresetId,
} from '../scene/pianoConfig';

interface ShowcaseHUDProps {
  activePreset: CameraPresetId;
  autoRotate: boolean;
  controlsExpanded: boolean;
  onSelectPreset: (preset: CameraPresetId) => void;
  onToggleAutoRotate: () => void;
  onResetView: () => void;
  onToggleControls: () => void;
}

/**
 * Editorial luxury overlay:
 *  - Minimal top-left title lockup (no pills, no dots, no clutter)
 *  - Single collapsible bottom-center control dock using solid rgba surface (no backdrop-filter over WebGL)
 */
export function ShowcaseHUD({
  activePreset,
  autoRotate,
  controlsExpanded,
  onSelectPreset,
  onToggleAutoRotate,
  onResetView,
  onToggleControls,
}: ShowcaseHUDProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* Top-left editorial brand & model title */}
      <header className="px-6 pt-6 sm:px-10 sm:pt-9">
        <p className="text-[11px] font-medium tracking-[0.34em] text-[#c8a96a]">
          PIANO COLLECTION
        </p>
        <h1 className="mt-1.5 font-[family-name:var(--font-display)] text-[clamp(1.75rem,3.4vw,2.75rem)] font-normal leading-[1.08] tracking-[0.02em] text-[#f4efe6] [text-wrap:balance]">
          Steinway &amp; Sons Model D
        </h1>
        <p className="mt-1.5 hidden text-xs tracking-[0.06em] text-[#9b958a] sm:block">
          Concert Grand · 274 cm · Ebony High Polish
        </p>
      </header>

      {/* Bottom-center unified collapsible control dock */}
      <div className="flex flex-col items-center px-3 pb-4 sm:px-6 sm:pb-6">
        <div
          className={`pointer-events-auto flex max-w-[min(940px,96vw)] flex-col items-center transition-transform duration-300 ease-out ${
            controlsExpanded ? 'translate-y-0' : 'translate-y-[calc(100%-30px)]'
          }`}
        >
          {/* Quiet collapse / expand tab */}
          <button
            type="button"
            onClick={onToggleControls}
            aria-expanded={controlsExpanded}
            aria-label={controlsExpanded ? '隱藏控制列' : '顯示控制列'}
            className="inline-flex h-[30px] items-center gap-1.5 border border-b-0 border-white/12 bg-[rgba(14,14,17,0.92)] px-4 text-[11px] font-medium tracking-[0.12em] text-[#b8b1a5] transition-colors hover:text-[#f4efe6] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a]"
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

          {/* Compact horizontal control strip (solid rgba, zero backdrop-filter) */}
          <nav
            aria-label="視角與展示控制"
            className="flex w-full flex-wrap items-center justify-center gap-1 border border-white/12 bg-[rgba(14,14,17,0.92)] p-1.5 sm:flex-nowrap sm:gap-1.5 sm:px-2.5 sm:py-2"
          >
            {/* Camera view buttons */}
            <div className="flex items-center gap-0.5 sm:gap-1">
              {CAMERA_PRESET_ORDER.map((presetId) => {
                const preset = CAMERA_PRESETS[presetId];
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
                className={`inline-flex min-h-[38px] whitespace-nowrap shrink-0 items-center gap-1.5 border px-2.5 text-xs tracking-[0.06em] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a] sm:min-h-[40px] sm:px-3.5 ${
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
                <span>{autoRotate ? '自動旋轉中' : '自動旋轉'}</span>
              </button>

              <button
                type="button"
                onClick={onResetView}
                aria-label="重置視角"
                className="inline-flex min-h-[38px] whitespace-nowrap shrink-0 items-center gap-1.5 border border-white/16 bg-white/[0.04] px-3 text-xs font-medium tracking-[0.08em] text-[#f4efe6] transition-colors hover:border-[#c8a96a]/65 hover:bg-[#c8a96a]/15 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a] sm:min-h-[40px] sm:px-4"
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
            拖曳旋轉 · 滾輪縮放 · R 重置視角 · H 隱藏控制列
          </p>
        )}
      </div>
    </div>
  );
}
