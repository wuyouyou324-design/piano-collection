import { useCallback, useEffect, useMemo, useState } from 'react';
import { CanvasErrorBoundary } from './components/CanvasErrorBoundary';
import { LoadingOverlay } from './components/LoadingOverlay';
import { ShowcaseHUD } from './components/ShowcaseHUD';
import { PianoCanvas } from './scene/PianoCanvas';
import {
  type CameraPresetId,
  createInitialShowcaseState,
  detectSoftwareWebGL,
  handleResetView,
  handleSelectPreset,
  handleToggleAutoRotate,
  handleToggleControls,
  handleUserInteractionStart,
  PIANO_MODEL_URL,
} from './scene/pianoConfig';

export default function App() {
  const [state, setState] = useState(createInitialShowcaseState);
  const [modelReady, setModelReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);

  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  // Optional query param allows verifying the error state gracefully without exposing debug UI
  const modelUrl = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('missingModel') === '1') {
      return '/models/nonexistent-piano.glb';
    }
    return PIANO_MODEL_URL;
  }, []);

  const onUserInteractStart = useCallback(() => {
    setState((prev) => handleUserInteractionStart(prev));
  }, []);

  const onSelectPreset = useCallback((preset: CameraPresetId) => {
    setState((prev) => handleSelectPreset(prev, preset));
  }, []);

  const onToggleAutoRotate = useCallback(() => {
    setState((prev) => handleToggleAutoRotate(prev));
  }, []);

  const onResetView = useCallback(() => {
    setState((prev) => handleResetView(prev));
  }, []);

  const onToggleControls = useCallback(() => {
    setState((prev) => handleToggleControls(prev));
  }, []);

  const onModelReady = useCallback(() => {
    setModelReady(true);
  }, []);

  const onContextLost = useCallback(() => {
    setContextLost(true);
  }, []);

  const onRetry = useCallback(() => {
    setContextLost(false);
    setModelReady(false);
    setCanvasKey((k) => k + 1);
  }, []);

  // Keyboard shortcuts: R = Reset view, H = Hide/Show controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'r') {
        onResetView();
      } else if (key === 'h') {
        onToggleControls();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onResetView, onToggleControls]);

  useEffect(() => {
    document.body.dataset.modelReady = String(modelReady);
    document.body.dataset.controlsExpanded = String(state.controlsExpanded);
  }, [modelReady, state.controlsExpanded]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#09090b]">
      <CanvasErrorBoundary onReset={onRetry}>
        {contextLost ? (
          <div
            role="alert"
            className="fixed inset-0 z-30 flex items-center justify-center bg-[#09090b] px-6 text-[#f4efe6]"
          >
            <div className="w-full max-w-md border border-[#c8a96a]/30 bg-[#111114] p-8 text-center">
              <p className="text-xs tracking-[0.22em] text-[#c8a96a]">PIANO COLLECTION</p>
              <h2 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-medium">
                圖形環境已中斷
              </h2>
              <p className="mt-3 text-sm text-[#9b958a]">
                WebGL 渲染環境暫時遺失，請點擊下方按鈕重新建立 3D 展示畫面。
              </p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-6 min-h-[42px] border border-[#c8a96a]/60 bg-[#c8a96a]/10 px-6 py-2 text-xs font-medium tracking-[0.14em] text-[#f4efe6] transition-colors hover:bg-[#c8a96a]/20"
              >
                重新啟動畫面
              </button>
            </div>
          </div>
        ) : (
          <PianoCanvas
            key={canvasKey}
            activePreset={state.activePreset}
            transitionNonce={state.transitionNonce}
            autoRotate={state.autoRotate}
            isSoftwareGl={isSoftwareGl}
            modelUrl={modelUrl}
            onUserInteractStart={onUserInteractStart}
            onContextLost={onContextLost}
            onModelReady={onModelReady}
          />
        )}
      </CanvasErrorBoundary>

      <LoadingOverlay visible={!modelReady && !contextLost} />

      <ShowcaseHUD
        activePreset={state.activePreset}
        autoRotate={state.autoRotate}
        controlsExpanded={state.controlsExpanded}
        onSelectPreset={onSelectPreset}
        onToggleAutoRotate={onToggleAutoRotate}
        onResetView={onResetView}
        onToggleControls={onToggleControls}
      />
    </main>
  );
}
