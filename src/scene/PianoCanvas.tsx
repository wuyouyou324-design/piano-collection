import { Suspense, useCallback, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { CAMERA_PRESETS, type CameraPresetId, PIANO_MODEL_URL } from './pianoConfig';
import { PianoModel } from './PianoModel';
import { StudioEnvironment } from './StudioEnvironment';
import { CameraRig } from './CameraRig';

interface PianoCanvasProps {
  activePreset: CameraPresetId;
  transitionNonce: number;
  autoRotate: boolean;
  isSoftwareGl: boolean;
  modelUrl?: string;
  onUserInteractStart: () => void;
  onContextLost: () => void;
  onModelReady: () => void;
}

function ReadySignal({ onReady }: { onReady: () => void }) {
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
  activePreset,
  transitionNonce,
  autoRotate,
  isSoftwareGl,
  modelUrl = PIANO_MODEL_URL,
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

  const hero = CAMERA_PRESETS.hero;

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
        <StudioEnvironment isSoftwareGl={isSoftwareGl} />
        <Suspense fallback={null}>
          <PianoModel isSoftwareGl={isSoftwareGl} modelUrl={modelUrl} />
          <ReadySignal onReady={onModelReady} />
        </Suspense>
        <CameraRig
          activePreset={activePreset}
          transitionNonce={transitionNonce}
          autoRotate={autoRotate}
          isSoftwareGl={isSoftwareGl}
          onUserInteractStart={onUserInteractStart}
        />
      </Canvas>
    </div>
  );
}
