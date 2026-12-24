import { Info, X } from 'lucide-react';
import type { PianoCatalogEntry } from '../data/pianos';

interface PianoInfoPanelProps {
  visible: boolean;
  piano: PianoCatalogEntry;
  onClose: () => void;
}

/**
 * Restrained brand & specification drawer stacked cleanly inside the unified bottom dock
 * so exhibition details stay accessible without cluttering or blocking the 3D stage.
 */
export function PianoInfoPanel({ visible, piano, onClose }: PianoInfoPanelProps) {
  if (!visible) {
    return null;
  }

  return (
    <section
      aria-label={`${piano.fullName} 型號資訊`}
      data-testid="piano-info-panel"
      className="pointer-events-auto w-full border border-b-0 border-white/12 bg-[rgba(14,14,17,0.95)] px-4 py-3.5 text-[#f4efe6] sm:px-5 sm:py-4"
    >
      <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Info className="h-3.5 w-3.5 shrink-0 text-[#c8a96a]" aria-hidden="true" />
            <h2 className="font-[family-name:var(--font-display)] text-lg font-normal tracking-[0.03em] text-[#f4efe6]">
              {piano.fullName}
            </h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#9b958a] max-w-2xl">
            {piano.description}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="關閉型號資訊"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center border border-white/12 text-[#9b958a] transition-colors hover:border-[#c8a96a]/50 hover:text-[#f4efe6] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
        {piano.specifications.map((spec) => (
          <div key={spec.label} className="min-w-0">
            <dt className="text-[10px] tracking-[0.14em] text-[#857f76]">{spec.label}</dt>
            <dd className="mt-0.5 text-xs text-[#e8e1d5] leading-snug">{spec.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-2.5 text-[11px] text-[#857f76]">
        <span>產地：{piano.origin}</span>
        <span>音源設定：{piano.audioConfig.label}</span>
      </div>
    </section>
  );
}
