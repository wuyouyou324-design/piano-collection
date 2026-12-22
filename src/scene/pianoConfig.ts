export type CameraPresetId = 'hero' | 'keyboard' | 'profile' | 'harp';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export const PIANO_MODEL_URL = '/models/steinway-model-d.glb';

export const CAMERA_LIMITS = {
  minDistance: 1.55,
  maxDistance: 8.5,
  minPolarAngle: 0.14,
  maxPolarAngle: Math.PI / 2 - 0.035,
  autoRotateSpeed: 0.42, // gentle luxury showroom turntable speed
  dampingFactor: 0.06,
  transitionLambda: 5.2,
} as const;

/**
 * Coordinates in Three.js Y-up space (exported from Blender Z-up via export_yup=True):
 *   - Keyboard faces +Z
 *   - Straight bass spine is -X
 *   - Curved treble bentside & open lid opening face +X
 *   - Piano bottom rests flush on Y = 0
 */
export const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  hero: {
    id: 'hero',
    label: '經典視角',
    // Iconic concert-hall 3/4 view with generous bottom clearance above the control dock
    position: [3.95, 2.15, 3.45],
    target: [-0.08, 0.50, -0.02],
    fov: 34,
  },
  keyboard: {
    id: 'keyboard',
    label: '鍵盤細節',
    position: [1.05, 1.24, 2.52],
    target: [-0.02, 0.68, 0.90],
    fov: 33,
  },
  profile: {
    id: 'profile',
    label: '琴體曲線',
    position: [4.25, 1.32, -0.22],
    target: [-0.08, 0.68, -0.04],
    fov: 33,
  },
  harp: {
    id: 'harp',
    label: '俯視琴弦',
    position: [2.05, 3.22, 0.50],
    target: [-0.12, 0.72, -0.08],
    fov: 35,
  },
};

export const CAMERA_PRESET_ORDER: CameraPresetId[] = ['hero', 'keyboard', 'profile', 'harp'];

export interface ShowcaseState {
  activePreset: CameraPresetId;
  autoRotate: boolean;
  userHasInteracted: boolean;
  controlsExpanded: boolean;
  transitionNonce: number;
}

export function createInitialShowcaseState(): ShowcaseState {
  return {
    activePreset: 'hero',
    autoRotate: true,
    userHasInteracted: false,
    controlsExpanded: true,
    transitionNonce: 0,
  };
}

/** Called immediately when the user orbits, pans, touches, or scrolls the 3D view. */
export function handleUserInteractionStart(state: ShowcaseState): ShowcaseState {
  if (!state.autoRotate && state.userHasInteracted) {
    return state;
  }
  return {
    ...state,
    autoRotate: false,
    userHasInteracted: true,
  };
}

/** Toggle idle auto-rotation explicitly from the control dock. */
export function handleToggleAutoRotate(state: ShowcaseState): ShowcaseState {
  return {
    ...state,
    autoRotate: !state.autoRotate,
  };
}

/** Switch to a camera preset and stop auto-rotation so the user can inspect the angle. */
export function handleSelectPreset(state: ShowcaseState, preset: CameraPresetId): ShowcaseState {
  return {
    ...state,
    activePreset: preset,
    autoRotate: false,
    transitionNonce: state.transitionNonce + 1,
  };
}

/** Restore the default hero showcase view. */
export function handleResetView(state: ShowcaseState): ShowcaseState {
  return {
    ...state,
    activePreset: 'hero',
    transitionNonce: state.transitionNonce + 1,
  };
}

/** Toggle collapsible bottom HUD dock. */
export function handleToggleControls(state: ShowcaseState): ShowcaseState {
  return {
    ...state,
    controlsExpanded: !state.controlsExpanded,
  };
}

/** Frame-rate independent exponential damping helper. */
export function dampValue(current: number, target: number, lambda: number, dt: number): number {
  const safeDt = Math.max(0, Math.min(dt, 0.25));
  return current + (target - current) * (1 - Math.exp(-lambda * safeDt));
}

export function vec3Distance(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Format user-friendly Traditional Chinese + English model error messages. */
export function formatLoadErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  if (typeof error === 'string' && error.trim().length > 0) {
    return error;
  }
  return '無法載入 3D 鋼琴模型，請確認檔案是否存在或重新整理頁面。';
}

/**
 * Detect software WebGL renderers (SwiftShader, llvmpipe, WARP) purely from the GPU renderer string
 * so rendering cost adapts gracefully without changing scene geometry, layout, or UI.
 */
export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) {
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}
