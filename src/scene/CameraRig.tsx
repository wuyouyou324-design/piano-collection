import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import {
  CAMERA_LIMITS,
  CAMERA_PRESETS,
  type CameraPreset,
  type CameraPresetId,
  vec3Distance,
} from './pianoConfig';

interface CameraRigProps {
  activePreset: CameraPresetId;
  cameraPresets?: Record<CameraPresetId, CameraPreset>;
  transitionNonce: number;
  autoRotate: boolean;
  isSoftwareGl: boolean;
  onUserInteractStart: () => void;
}

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function getResponsiveFov(baseFov: number, width: number, height: number): number {
  const aspect = width / Math.max(1, height);
  if (aspect >= 1.0) {
    return baseFov;
  }
  // Widen vertical FOV on narrow portrait screens so both the Model D and Artist Bench fit cleanly
  return Math.min(72, Math.round(baseFov / Math.pow(aspect, 0.68)));
}

/**
 * Manages damped OrbitControls, smooth preset/reset camera transitions, and gentle idle
 * auto-rotation that immediately yields to the user on drag, touch, or scroll wheel.
 */
export function CameraRig({
  activePreset,
  cameraPresets = CAMERA_PRESETS,
  transitionNonce,
  autoRotate,
  isSoftwareGl,
  onUserInteractStart,
}: CameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera, size, invalidate } = useThree();
  const isTransitioningRef = useRef(false);
  const lastNonceRef = useRef(transitionNonce);
  const onUserInteractRef = useRef(onUserInteractStart);
  onUserInteractRef.current = onUserInteractStart;

  // Apply responsive FOV on initial load and viewport resize (e.g. mobile portrait vs desktop)
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera) || isTransitioningRef.current) {
      return;
    }
    const targetFov = getResponsiveFov(cameraPresets[activePreset].fov, size.width, size.height);
    if (Math.abs(camera.fov - targetFov) > 0.25) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
      invalidate();
    }
  }, [size.width, size.height, activePreset, cameraPresets, camera, invalidate]);

  // Trigger smooth damped transition when Reset View or a preset button is pressed
  useEffect(() => {
    if (transitionNonce === lastNonceRef.current) {
      return;
    }
    lastNonceRef.current = transitionNonce;
    const preset = cameraPresets[activePreset];
    const responsiveFov = getResponsiveFov(preset.fov, size.width, size.height);
    if (isSoftwareGl && controlsRef.current) {
      // Snap cleanly on demand-rendered software WebGL and redraw once
      camera.position.set(...preset.position);
      controlsRef.current.target.set(...preset.target);
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = responsiveFov;
        camera.updateProjectionMatrix();
      }
      controlsRef.current.update();
      isTransitioningRef.current = false;
      invalidate();
      return;
    }
    isTransitioningRef.current = true;
    invalidate();
  }, [activePreset, cameraPresets, transitionNonce, camera, size.width, size.height, isSoftwareGl, invalidate]);

  // Listen for immediate user interaction to cancel auto-rotate and any scripted camera glide
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) {
      return;
    }
    const handleStart = () => {
      isTransitioningRef.current = false;
      onUserInteractRef.current();
    };
    const handleChange = () => {
      if (isSoftwareGl) {
        invalidate();
      }
    };
    controls.addEventListener('start', handleStart);
    controls.addEventListener('change', handleChange);
    return () => {
      controls.removeEventListener('start', handleStart);
      controls.removeEventListener('change', handleChange);
    };
  }, [isSoftwareGl, invalidate]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) {
      return;
    }
    const dt = Math.min(delta, 0.1);

    if (isTransitioningRef.current) {
      const preset = cameraPresets[activePreset];
      const responsiveFov = getResponsiveFov(preset.fov, size.width, size.height);
      _targetPos.set(...preset.position);
      _targetLook.set(...preset.target);
      const alpha = 1 - Math.exp(-CAMERA_LIMITS.transitionLambda * dt);

      camera.position.lerp(_targetPos, alpha);
      controls.target.lerp(_targetLook, alpha);

      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, responsiveFov, alpha);
        camera.updateProjectionMatrix();
      }

      controls.update();

      const posArr: [number, number, number] = [camera.position.x, camera.position.y, camera.position.z];
      const tgtArr: [number, number, number] = [controls.target.x, controls.target.y, controls.target.z];
      if (vec3Distance(posArr, preset.position) < 0.015 && vec3Distance(tgtArr, preset.target) < 0.015) {
        camera.position.copy(_targetPos);
        controls.target.copy(_targetLook);
        if (camera instanceof THREE.PerspectiveCamera) {
          camera.fov = responsiveFov;
          camera.updateProjectionMatrix();
        }
        controls.update();
        isTransitioningRef.current = false;
      } else {
        invalidate();
      }
    }
  });

  // Expose lightweight state to DOM for verification scripts without adding visible debug UI
  useEffect(() => {
    document.body.dataset.cameraPreset = activePreset;
    document.body.dataset.autoRotate = String(autoRotate);
  }, [activePreset, autoRotate]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={cameraPresets.hero.target}
      enableDamping={!isSoftwareGl}
      dampingFactor={CAMERA_LIMITS.dampingFactor}
      enablePan={false}
      enableZoom
      enableRotate
      rotateSpeed={0.72}
      zoomSpeed={0.85}
      minDistance={CAMERA_LIMITS.minDistance}
      maxDistance={CAMERA_LIMITS.maxDistance}
      minPolarAngle={CAMERA_LIMITS.minPolarAngle}
      maxPolarAngle={CAMERA_LIMITS.maxPolarAngle}
      autoRotate={!isSoftwareGl && autoRotate}
      autoRotateSpeed={CAMERA_LIMITS.autoRotateSpeed}
    />
  );
}
