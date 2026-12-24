import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { GalleryHome } from './components/GalleryHome';
import {
  buildPianoSearchQuery,
  getPianoById,
  parsePianoIdFromSearch,
  PIANO_CATALOG,
} from './data/pianos';

// Lazy-load the entire 3D exhibition chunk so the home gallery loads zero WebGL/GLB assets
const PianoShowcaseView = lazy(() => import('./components/PianoShowcaseView'));

function ExhibitionFallback({ title }: { title: string }) {
  return (
    <main className="flex h-screen w-screen flex-col items-center justify-center bg-[#09090b] px-6 text-[#f4efe6]">
      <p className="text-xs tracking-[0.34em] text-[#c8a96a]">PIANO COLLECTION</p>
      <h2 className="mt-2.5 text-center font-[family-name:var(--font-display)] text-3xl font-normal tracking-wide sm:text-4xl">
        {title}
      </h2>
      <div className="mt-8 h-px w-48 overflow-hidden bg-white/10">
        <div
          className="h-full bg-[#c8a96a]"
          style={{ transform: 'scaleX(0.24)', transformOrigin: 'left center' }}
        />
      </div>
      <p className="mt-3 text-xs tracking-[0.12em] text-[#9b958a]">準備展廳環境中...</p>
    </main>
  );
}

export default function App() {
  const [selectedPianoId, setSelectedPianoId] = useState<string | null>(() =>
    parsePianoIdFromSearch(window.location.search)
  );

  const selectedPiano = getPianoById(selectedPianoId);

  const syncUrl = useCallback((pianoId: string | null) => {
    const nextSearch = buildPianoSearchQuery(window.location.search, pianoId);
    const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
    window.history.pushState({ pianoId }, '', nextUrl);
  }, []);

  const handleSelectPiano = useCallback(
    (pianoId: string) => {
      if (!getPianoById(pianoId)) {
        return;
      }
      syncUrl(pianoId);
      setSelectedPianoId(pianoId);
    },
    [syncUrl]
  );

  const handleBackToGallery = useCallback(() => {
    syncUrl(null);
    setSelectedPianoId(null);
  }, [syncUrl]);

  // Support browser back/forward navigation cleanly
  useEffect(() => {
    const onPopState = () => {
      setSelectedPianoId(parsePianoIdFromSearch(window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!selectedPiano) {
      document.body.dataset.view = 'gallery';
      document.body.dataset.pianoId = '';
      document.body.dataset.modelReady = 'false';
      document.body.dataset.interactiveKeyCount = '0';
      document.body.dataset.activeKeyCount = '0';
      document.body.dataset.playbackStatus = 'idle';
      document.title = 'PIANO COLLECTION — Concert Grand 3D Gallery';
    } else {
      document.title = `${selectedPiano.fullName} — PIANO COLLECTION`;
    }
  }, [selectedPiano]);

  if (!selectedPiano) {
    return <GalleryHome pianos={PIANO_CATALOG} onSelectPiano={handleSelectPiano} />;
  }

  return (
    <Suspense fallback={<ExhibitionFallback title={selectedPiano.fullName} />}>
      <PianoShowcaseView
        key={selectedPiano.id}
        piano={selectedPiano}
        onBackToGallery={handleBackToGallery}
      />
    </Suspense>
  );
}
