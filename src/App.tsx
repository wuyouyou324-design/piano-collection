import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type AudioEngineSnapshot,
  PianoAudioEngine,
} from './audio/pianoAudioEngine';
import {
  clampVolume,
  getBindingByCode,
  PIANO_AUDIO_BASE_URL,
  shouldIgnoreKeyboardEvent,
} from './audio/pianoSamples';
import {
  PianoSequencer,
  type SequencerSnapshot,
} from './audio/pianoSequencer';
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

const INITIAL_AUDIO_SNAPSHOT: AudioEngineSnapshot = {
  status: 'idle',
  progress: 0,
  coreReady: false,
  errorMessage: null,
};

const INITIAL_SEQUENCER_SNAPSHOT: SequencerSnapshot = {
  status: 'idle',
  pieceId: null,
  currentTime: 0,
  duration: 0,
  errorMessage: null,
};

export default function App() {
  const [state, setState] = useState(createInitialShowcaseState);
  const [modelReady, setModelReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);

  // Playable piano state
  const [playMode, setPlayMode] = useState(false);
  const [playPanelOpen, setPlayPanelOpen] = useState(false);
  const [musicLibraryOpen, setMusicLibraryOpen] = useState(false);
  const [volume, setVolume] = useState(0.78);
  const [muted, setMuted] = useState(false);
  const [audioSnap, setAudioSnap] = useState<AudioEngineSnapshot>(INITIAL_AUDIO_SNAPSHOT);
  const [playbackSnap, setPlaybackSnap] = useState<SequencerSnapshot>(INITIAL_SEQUENCER_SNAPSHOT);
  const [activeMidis, setActiveMidis] = useState<number[]>([]);

  // Mutable refs keep 3D key animations at 60Hz with zero unnecessary React re-renders
  const activeMidisRef = useRef<Set<number>>(new Set());
  const noteSourcesRef = useRef<Map<number, Set<string>>>(new Map());
  const pressedCodesRef = useRef<Set<string>>(new Set());
  const keyVersionRef = useRef(0);
  const invalidateRef = useRef<(() => void) | null>(null);
  const audioEngineRef = useRef<PianoAudioEngine | null>(null);
  const sequencerRef = useRef<PianoSequencer | null>(null);
  const playModeRef = useRef(playMode);
  playModeRef.current = playMode;
  const autoPlayingRef = useRef(false);
  autoPlayingRef.current =
    playbackSnap.status === 'playing' || playbackSnap.status === 'loading';

  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  // Optional query params allow verifying error states gracefully without exposing debug UI
  const modelUrl = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('missingModel') === '1') {
      return '/models/nonexistent-piano.glb';
    }
    return PIANO_MODEL_URL;
  }, []);

  const audioBaseUrl = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('missingAudio') === '1') {
      return '/audio/nonexistent-piano';
    }
    return PIANO_AUDIO_BASE_URL;
  }, []);

  const syncActiveMidis = useCallback(() => {
    keyVersionRef.current += 1;
    setActiveMidis(Array.from(activeMidisRef.current));
    invalidateRef.current?.();
  }, []);

  // Initialize Web Audio sampler engine & built-in sequencer once and clean up on unmount
  useEffect(() => {
    const engine = new PianoAudioEngine(audioBaseUrl);
    audioEngineRef.current = engine;
    const unsubscribeAudio = engine.subscribe((snap) => {
      setAudioSnap(snap);
    });

    const sequencer = new PianoSequencer(engine, (midis) => {
      activeMidisRef.current.clear();
      for (let i = 0; i < midis.length; i++) {
        activeMidisRef.current.add(midis[i]);
      }
      keyVersionRef.current += 1;
      setActiveMidis(midis);
      invalidateRef.current?.();
    });
    sequencerRef.current = sequencer;
    const unsubscribeSeq = sequencer.subscribe((snap) => {
      setPlaybackSnap(snap);
    });

    return () => {
      unsubscribeSeq();
      sequencer.dispose();
      sequencerRef.current = null;
      unsubscribeAudio();
      engine.dispose();
      audioEngineRef.current = null;
    };
  }, [audioBaseUrl]);

  // Keep engine gain synced smoothly with volume/mute controls
  useEffect(() => {
    audioEngineRef.current?.setVolume(volume, muted);
  }, [volume, muted]);

  const releaseManualNotes = useCallback(() => {
    pressedCodesRef.current.clear();
    noteSourcesRef.current.clear();
    if (!autoPlayingRef.current && activeMidisRef.current.size > 0) {
      activeMidisRef.current.clear();
      syncActiveMidis();
    }
    audioEngineRef.current?.releaseManualVoices();
  }, [syncActiveMidis]);

  const triggerNoteDown = useCallback(
    (midi: number, sourceId: string, velocity = 0.86) => {
      // Prevent manual key clicks or keyboard input from conflicting with built-in playback
      if (autoPlayingRef.current) {
        return;
      }
      const engine = audioEngineRef.current;
      if (engine) {
        void engine.resume();
        if (engine.getSnapshot().status === 'idle') {
          void engine.load();
        }
        engine.playNote(midi, velocity);
      }

      let sources = noteSourcesRef.current.get(midi);
      if (!sources) {
        sources = new Set<string>();
        noteSourcesRef.current.set(midi, sources);
      }
      sources.add(sourceId);
      activeMidisRef.current.add(midi);
      syncActiveMidis();
    },
    [syncActiveMidis]
  );

  const triggerNoteUp = useCallback(
    (midi: number, sourceId: string) => {
      const sources = noteSourcesRef.current.get(midi);
      if (!sources) {
        return;
      }
      sources.delete(sourceId);
      if (sources.size === 0) {
        noteSourcesRef.current.delete(midi);
        if (!autoPlayingRef.current) {
          activeMidisRef.current.delete(midi);
          audioEngineRef.current?.stopNote(midi);
          syncActiveMidis();
        }
      }
    },
    [syncActiveMidis]
  );

  const releaseAllNotes = useCallback(() => {
    sequencerRef.current?.stop();
    pressedCodesRef.current.clear();
    noteSourcesRef.current.clear();
    if (activeMidisRef.current.size > 0) {
      activeMidisRef.current.clear();
      syncActiveMidis();
    }
    audioEngineRef.current?.releaseAll();
  }, [syncActiveMidis]);

  // Stable callbacks for 3D pointer interactions
  const on3DKeyDown = useCallback(
    (midi: number, velocity?: number) => {
      triggerNoteDown(midi, 'pointer', velocity);
    },
    [triggerNoteDown]
  );

  const on3DKeyUp = useCallback(
    (midi: number) => {
      triggerNoteUp(midi, 'pointer');
    },
    [triggerNoteUp]
  );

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

  const onTogglePlayMode = useCallback(() => {
    setPlayMode((prev) => {
      const next = !prev;
      if (next) {
        // Stop any built-in song so manual playing takes full control without conflict
        sequencerRef.current?.stop();
        setMusicLibraryOpen(false);
        setPlayPanelOpen(true);
        setState((s) => handleSelectPreset(s, 'keyboard'));
        const engine = audioEngineRef.current;
        if (engine) {
          void engine.resume();
          if (engine.getSnapshot().status === 'idle') {
            void engine.load();
          }
        }
      } else {
        releaseManualNotes();
      }
      return next;
    });
  }, [releaseManualNotes]);

  const onTogglePlayPanel = useCallback(() => {
    setPlayPanelOpen((prev) => {
      const next = !prev;
      if (next) {
        setMusicLibraryOpen(false);
        const engine = audioEngineRef.current;
        if (engine && engine.getSnapshot().status === 'idle') {
          void engine.load();
        }
      }
      return next;
    });
  }, []);

  const onToggleMusicLibrary = useCallback(() => {
    setMusicLibraryOpen((prev) => {
      const next = !prev;
      if (next) {
        setPlayPanelOpen(false);
        const engine = audioEngineRef.current;
        if (engine && engine.getSnapshot().status === 'idle') {
          void engine.load();
        }
      }
      return next;
    });
  }, []);

  const onPlayPiece = useCallback(
    (pieceId: string) => {
      // Clear any manual held keys/mode cleanly before starting built-in performance
      pressedCodesRef.current.clear();
      noteSourcesRef.current.clear();
      setPlayMode(false);
      setState((prev) => {
        if (prev.activePreset === 'hero' && prev.autoRotate) {
          return handleSelectPreset(prev, 'keyboard');
        }
        return prev;
      });
      void sequencerRef.current?.play(pieceId);
    },
    []
  );

  const onPausePiece = useCallback(() => {
    sequencerRef.current?.pause();
  }, []);

  const onStopPiece = useCallback(() => {
    sequencerRef.current?.stop();
  }, []);

  const onVolumeChange = useCallback((nextVol: number) => {
    const clamped = clampVolume(nextVol);
    setVolume(clamped);
    if (clamped > 0) {
      setMuted(false);
    }
  }, []);

  const onToggleMute = useCallback(() => {
    setMuted((prev) => !prev);
  }, []);

  const onRetryAudio = useCallback(() => {
    const engine = audioEngineRef.current;
    if (engine) {
      void engine.resume();
      void engine.load(true);
    }
  }, []);

  const onModelReady = useCallback(() => {
    setModelReady(true);
  }, []);

  const onContextLost = useCallback(() => {
    releaseAllNotes();
    setContextLost(true);
  }, [releaseAllNotes]);

  const onRetry = useCallback(() => {
    setContextLost(false);
    setModelReady(false);
    setCanvasKey((k) => k + 1);
  }, []);

  // Keyboard shortcuts & polyphonic piano playing (ignores repeats, modifiers, and form inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || shouldIgnoreKeyboardEvent(e.target)) {
        return;
      }

      const binding = getBindingByCode(e.code);
      if (playModeRef.current && !autoPlayingRef.current && binding) {
        if (e.repeat || pressedCodesRef.current.has(e.code)) {
          return;
        }
        e.preventDefault();
        pressedCodesRef.current.add(e.code);
        triggerNoteDown(binding.midi, `kbd:${e.code}`, 0.84);
        return;
      }

      if (e.repeat) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'r') {
        onResetView();
      } else if (key === 'h' && !playModeRef.current) {
        onToggleControls();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const binding = getBindingByCode(e.code);
      if (binding && pressedCodesRef.current.has(e.code)) {
        pressedCodesRef.current.delete(e.code);
        triggerNoteUp(binding.midi, `kbd:${e.code}`);
      }
    };

    const onWindowBlur = () => {
      releaseManualNotes();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [onResetView, onToggleControls, triggerNoteDown, triggerNoteUp, releaseManualNotes]);

  useEffect(() => {
    document.body.dataset.modelReady = String(modelReady);
    document.body.dataset.controlsExpanded = String(state.controlsExpanded);
    document.body.dataset.playMode = String(playMode);
    document.body.dataset.playPanelOpen = String(playPanelOpen);
    document.body.dataset.musicLibraryOpen = String(musicLibraryOpen);
    document.body.dataset.playbackStatus = playbackSnap.status;
    document.body.dataset.currentPieceId = playbackSnap.pieceId ?? '';
    document.body.dataset.audioStatus = audioSnap.status;
    document.body.dataset.activeKeyCount = String(activeMidis.length);
  }, [
    modelReady,
    state.controlsExpanded,
    playMode,
    playPanelOpen,
    musicLibraryOpen,
    playbackSnap.status,
    playbackSnap.pieceId,
    audioSnap.status,
    activeMidis.length,
  ]);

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
            playMode={playMode}
            activeMidisRef={activeMidisRef}
            keyVersionRef={keyVersionRef}
            invalidateRef={invalidateRef}
            onKeyDownNote={on3DKeyDown}
            onKeyUpNote={on3DKeyUp}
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
        playMode={playMode}
        playPanelOpen={playPanelOpen}
        musicLibraryOpen={musicLibraryOpen}
        playback={playbackSnap}
        audio={audioSnap}
        volume={volume}
        muted={muted}
        activeMidis={activeMidis}
        onSelectPreset={onSelectPreset}
        onToggleAutoRotate={onToggleAutoRotate}
        onResetView={onResetView}
        onToggleControls={onToggleControls}
        onTogglePlayMode={onTogglePlayMode}
        onTogglePlayPanel={onTogglePlayPanel}
        onToggleMusicLibrary={onToggleMusicLibrary}
        onPlayPiece={onPlayPiece}
        onPausePiece={onPausePiece}
        onStopPiece={onStopPiece}
        onVolumeChange={onVolumeChange}
        onToggleMute={onToggleMute}
        onRetryAudio={onRetryAudio}
      />
    </main>
  );
}
