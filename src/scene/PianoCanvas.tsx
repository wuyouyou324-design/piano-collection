import { type MutableRefObject, Suspense, useCallback, useEffect, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CAMERA_PRESETS,
  type CameraPreset,
  type CameraPresetId,
  PIANO_MODEL_URL,
} from './pianoConfig';
import type { PianoLightingConfig } from '../data/pianos';
import { PianoModel } from './PianoModel';
import { StudioEnvironment } from './StudioEnvironment';
import { CameraRig } from './CameraRig';

interface PianoCanvasProps {
  pianoId?: string;
  activePreset: CameraPresetId;
  cameraPresets?: Record<CameraPresetId, CameraPreset>;
  lighting?: PianoLightingConfig;
  transitionNonce: number;
  autoRotate: boolean;
  isSoftwareGl: boolean;
  modelUrl?: string;
  playMode: boolean;
  activeMidisRef: MutableRefObject<Set<number>>;
  keyVersionRef: MutableRefObject<number>;
  invalidateRef: MutableRefObject<(() => void) | null>;
  onKeyDownNote: (midi: number, velocity?: number) => void;
  onKeyUpNote: (midi: number) => void;
  onUserInteractStart: () => void;
  onContextLost: () => void;
  onModelReady: () => void;
}

function ReadySignal({
  onReady,
  invalidateRef,
}: {
  onReady: () => void;
  invalidateRef: MutableRefObject<(() => void) | null>;
}) {
  const { invalidate } = useThree();
  useEffect(() => {
    invalidateRef.current = invalidate;
    return () => {
      invalidateRef.current = null;
    };
  }, [invalidate, invalidateRef]);
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
}

/**
 * Isolated full-bleed React Three Fiber canvas container so HUD state changes
 * never recreate the WebGL context.
 */
export function PianoCanvas({
  pianoId = 'steinway-model-d',
  activePreset,
  cameraPresets = CAMERA_PRESETS,
  lighting,
  transitionNonce,
  autoRotate,
  isSoftwareGl,
  modelUrl = PIANO_MODEL_URL,
  playMode,
  activeMidisRef,
  keyVersionRef,
  invalidateRef,
  onKeyDownNote,
  onKeyUpNote,
  onUserInteractStart,
  onContextLost,
  onModelReady,
}: PianoCanvasProps) {
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);

  const handleCreated = useCallback(
    ({ gl }: { gl: THREE.WebGLRenderer }) => {
      gl.outputColorSpace = THREE.SRGBColorSpace;
      gl.toneMapping = THREE.ACESFilmicToneMapping;
      gl.toneMappingExposure = 1.08;
      setCanvasEl(gl.domElement);
    },
    []
  );

  useEffect(() => {
    if (!canvasEl) {
      return;
    }
    const onLost = (e: Event) => {
      e.preventDefault();
      onContextLost();
    };
    canvasEl.addEventListener('webglcontextlost', onLost, false);
    return () => {
      canvasEl.removeEventListener('webglcontextlost', onLost, false);
    };
  }, [canvasEl, onContextLost]);

  const hero = cameraPresets.hero;

  return (
    <div
      className="fixed inset-0 h-full w-full select-none bg-[#070709]"
      data-testid="piano-canvas-container"
    >
      <Canvas
        shadows={!isSoftwareGl}
        dpr={isSoftwareGl ? 1 : [1, 2]}
        frameloop={isSoftwareGl ? 'demand' : 'always'}
        camera={{
          position: hero.position,
          fov: hero.fov,
          near: 0.1,
          far: 80,
        }}
        gl={{
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onCreated={handleCreated}
      >
        <StudioEnvironment isSoftwareGl={isSoftwareGl} pianoId={pianoId} lighting={lighting} />
        <Suspense fallback={null}>
          <PianoModel
            pianoId={pianoId}
            isSoftwareGl={isSoftwareGl}
            modelUrl={modelUrl}
            playMode={playMode}
            activeMidisRef={activeMidisRef}
            keyVersionRef={keyVersionRef}
            onKeyDownNote={onKeyDownNote}
            onKeyUpNote={onKeyUpNote}
          />
          <ReadySignal onReady={onModelReady} invalidateRef={invalidateRef} />
        </Suspense>
        <CameraRig
          activePreset={activePreset}
          cameraPresets={cameraPresets}
          transitionNonce={transitionNonce}
          autoRotate={autoRotate}
          isSoftwareGl={isSoftwareGl}
          onUserInteractStart={onUserInteractStart}
        />
      </Canvas>
    </div>
  );
}

export default PianoCanvas;
