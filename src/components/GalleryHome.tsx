import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { PianoCatalogEntry } from '../data/pianos';
import { PIANO_THUMBNAILS } from '../data/pianoThumbnails';

interface GalleryHomeProps {
  pianos: PianoCatalogEntry[];
  onSelectPiano: (pianoId: string) => void;
}

interface PianoCardProps {
  piano: PianoCatalogEntry;
  index: number;
  onSelect: (pianoId: string) => void;
}

function PianoGalleryCard({ piano, index, onSelect }: PianoCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const thumbnailUrl = PIANO_THUMBNAILS[piano.thumbnailKey];

  return (
    <article
      data-piano-card={piano.id}
      className="group relative flex h-full flex-col border border-white/10 bg-[#101013] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#c8a96a]/45"
    >
      {/* 4:3 product photography stage */}
      <button
        type="button"
        onClick={() => onSelect(piano.id)}
        aria-label={`進入 ${piano.fullName} 3D 展示`}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[#0a0a0d] text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a]"
      >
        {imageFailed ? (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#161518] via-[#0d0d10] to-[#08080a] px-6 text-center">
            <span className="text-[11px] tracking-[0.28em] text-[#c8a96a]">{piano.brand}</span>
            <span className="mt-1 font-[family-name:var(--font-display)] text-3xl text-[#f4efe6]">
              {piano.model}
            </span>
          </div>
        ) : (
          <img
            src={thumbnailUrl}
            alt={piano.thumbnailAlt}
            referrerPolicy="no-referrer"
            loading={index < 3 ? 'eager' : 'lazy'}
            onError={() => setImageFailed(true)}
            className="h-full w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.035]"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101013] via-transparent to-transparent opacity-55 transition-opacity duration-500 group-hover:opacity-35"
        />
      </button>

      {/* Editorial card body */}
      <div className="flex flex-1 flex-col px-6 pb-6 pt-5 sm:px-7 sm:pb-7 sm:pt-6">
        <p className="flex flex-wrap items-center gap-x-2 text-[11px] tracking-[0.18em] text-[#c8a96a] uppercase">
          <span>{piano.category}</span>
          <span aria-hidden="true" className="text-white/20">
            ·
          </span>
          <span className="tabular-nums text-[#b8b1a5]">{piano.lengthSummary}</span>
        </p>

        <h2 className="mt-2 font-[family-name:var(--font-display)] text-[clamp(1.38rem,1.9vw,1.82rem)] font-normal leading-[1.14] tracking-[0.015em] text-[#f4efe6] [text-wrap:balance]">
          {piano.fullName}
        </h2>

        <p className="mt-3 text-sm leading-relaxed text-[#9b958a]">
          {piano.shortDescription}
        </p>

        {/* Bottom-aligned action bar */}
        <div className="mt-auto pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
          <span className="text-[11px] tracking-[0.12em] text-[#857f76] whitespace-nowrap">
            {piano.origin}
          </span>

          <button
            type="button"
            onClick={() => onSelect(piano.id)}
            aria-label={`Explore ${piano.fullName} 進入展示`}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 border border-[#c8a96a]/45 bg-[#c8a96a]/8 px-4 text-xs font-medium tracking-[0.1em] text-[#dfc287] whitespace-nowrap transition-colors duration-200 hover:border-[#c8a96a]/85 hover:bg-[#c8a96a]/18 hover:text-[#f4efe6] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#c8a96a]"
          >
            <span>Explore · 進入展示</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Luxury dark-obsidian gallery landing page. Deliberately mounts zero WebGL / 3D assets
 * so initial paint stays instant and full GLB models load strictly on demand.
 */
export function GalleryHome({ pianos, onSelectPiano }: GalleryHomeProps) {
  return (
    <main
      data-testid="gallery-home"
      className="relative h-screen w-screen overflow-y-auto overflow-x-hidden bg-[#09090b] text-[#f4efe6]"
    >
      {/* Subtle overhead warm gallery glow (pure CSS, zero canvas cost) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_70%_45%_at_50%_-10%,rgba(200,169,106,0.10),transparent_70%)]"
      />

      <div className="relative mx-auto flex min-h-full w-full max-w-[1340px] flex-col px-6 py-10 sm:px-10 sm:py-14 lg:py-16">
        {/* Minimal editorial masthead */}
        <header className="flex flex-col items-start justify-between gap-4 border-b border-white/10 pb-8 sm:flex-row sm:items-end sm:pb-10">
          <div>
            <p className="text-[11px] font-medium tracking-[0.36em] text-[#c8a96a]">
              PIANO COLLECTION
            </p>
            <h1 className="mt-2.5 font-[family-name:var(--font-display)] text-[clamp(2.25rem,4.6vw,3.6rem)] font-normal leading-[1.06] tracking-[0.02em] text-[#f4efe6] [text-wrap:balance]">
              典藏音樂會平台鋼琴
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed tracking-[0.02em] text-[#9b958a]">
              精選旗艦級 3D 互動鋼琴展廳。點選琴款即可自由旋轉鑑賞、親手試彈 88 / 97 鍵，並聆聽內建自動演奏樂曲。
            </p>
          </div>

          <p className="shrink-0 text-[11px] tabular-nums tracking-[0.2em] text-[#857f76] uppercase">
            {String(pianos.length).padStart(2, '0')} Concert Grands
          </p>
        </header>

        {/* Balanced gallery grid */}
        <section
          aria-label="鋼琴典藏列表"
          className="mt-8 grid flex-1 grid-cols-1 items-stretch gap-6 sm:mt-10 md:grid-cols-2 lg:grid-cols-3 lg:gap-7"
        >
          {pianos.map((piano, index) => (
            <PianoGalleryCard
              key={piano.id}
              piano={piano}
              index={index}
              onSelect={onSelectPiano}
            />
          ))}
        </section>

        {/* Quiet gallery colophon */}
        <footer className="mt-10 flex flex-col gap-2 border-t border-white/8 pt-6 text-[11px] tracking-[0.12em] text-[#736d63] sm:mt-12 sm:flex-row sm:items-center sm:justify-between">
          <span>3D 模型與音源採按需載入，點擊進入專屬展廳</span>
          <span>Steinway &amp; Sons · Yamaha · Bösendorfer</span>
        </footer>
      </div>
    </main>
  );
}
