import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import * as THREE from 'three';

import type { PianoLightingConfig } from '../data/pianos';
import { createSoftboxTexture } from './pbrTextures';

interface StudioEnvironmentProps {
  isSoftwareGl: boolean;
  pianoId?: string;
  lighting?: PianoLightingConfig;
}

const DEFAULT_LIGHTING: PianoLightingConfig = {
  keyLightColor: '#ffefd4',
  rimLightColor: '#ebd09c',
  fillLightColor: '#8ba6ce',
  spotLightColor: '#ffebd0',
  floorRingColor: '#c8a96a',
};

/**
 * Generates a deep obsidian showroom floor texture with a restrained warm center pool
 * that melts invisibly into the dark gallery background (zero visible horizon cutoff).
 */
function createShowroomFloorTextures(maxAnisotropy: number) {
  const size = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d')!;
  const grad = cctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, '#181614');
  grad.addColorStop(0.14, '#111011');
  grad.addColorStop(0.32, '#0a0a0c');
  grad.addColorStop(0.55, '#070709');
  grad.addColorStop(1.0, '#070709');
  cctx.fillStyle = grad;
  cctx.fillRect(0, 0, size, size);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = maxAnisotropy;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#b4b4b4';
  rctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 4200; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 24634.6345) % 1;
    const px = Math.abs(x) * size;
    const py = Math.abs(y) * size;
    const lum = 152 + Math.floor(Math.abs(Math.sin(i * 3.17)) * 48);
    rctx.fillStyle = `rgb(${lum},${lum},${lum})`;
    rctx.fillRect(px, py, 2, 2);
  }
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sctx = shadowCanvas.getContext('2d')!;
  const sgrad = sctx.createRadialGradient(128, 128, 16, 128, 128, 124);
  sgrad.addColorStop(0.0, 'rgba(0,0,0,0.88)');
  sgrad.addColorStop(0.55, 'rgba(0,0,0,0.42)');
  sgrad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, 256, 256);
  const contactMap = new THREE.CanvasTexture(shadowCanvas);

  // Radial alpha fade so the circular stage melts into infinite dark space with zero horizon seam from any angle
  const alphaCanvas = document.createElement('canvas');
  alphaCanvas.width = 256;
  alphaCanvas.height = 256;
  const actx = alphaCanvas.getContext('2d')!;
  const agrad = actx.createRadialGradient(128, 128, 22, 128, 128, 126);
  agrad.addColorStop(0.0, '#ffffff');
  agrad.addColorStop(0.32, '#e6e6e6');
  agrad.addColorStop(0.62, '#5a5a5a');
  agrad.addColorStop(0.86, '#141414');
  agrad.addColorStop(1.0, '#000000');
  actx.fillStyle = agrad;
  actx.fillRect(0, 0, 256, 256);
  const alphaMap = new THREE.CanvasTexture(alphaCanvas);

  return { colorMap, roughnessMap, contactMap, alphaMap };
}

/**
 * Custom dark-gallery PMREM environment map with dark studio walls and surgical,
 * elongated softbox strips so black Steinway lacquer stays deep obsidian with crisp,
 * jewel-like edge highlights rather than washing out into chrome/silver.
 */
function buildShowroomEnvMap(renderer: THREE.WebGLRenderer, isYamahaCfx: boolean): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const studio = new THREE.Scene();
  studio.background = new THREE.Color(isYamahaCfx ? '#0d0d10' : '#09090b');

  const disposables: Array<{ dispose: () => void }> = [];

  if (isYamahaCfx) {
    // Tight, restrained grazing studio strips placed high & behind the silhouette:
    // flat panels stay deep jet-black while crisp chamfered edges catch clean architectural lines.
    const addSoftbox = (
      pos: [number, number, number],
      lookAt: [number, number, number],
      size: [number, number],
      color: [number, number, number],
      softness = 0.65
    ) => {
      const geo = new THREE.PlaneGeometry(size[0], size[1]);
      const tex = createSoftboxTexture(color, softness);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...pos);
      mesh.lookAt(...lookAt);
      studio.add(mesh);
      disposables.push(geo, tex, mat);
    };

    // High narrow overhead rim strip tracing the sharp lid edge & curved bentside lip
    addSoftbox([0.8, 9.2, -0.8], [0, 0.7, 0], [11, 3.2], [0.54, 0.56, 0.60], 0.68);
    // Low-intensity grazing side rim along treble waist (never floods front cheek/fallboard)
    addSoftbox([10.5, 2.2, -2.6], [0, 0.7, -0.4], [10, 2.4], [0.42, 0.44, 0.48], 0.68);
    // Cool rear silhouette strip separating sharp bass spine & matte lid from dark gallery
    addSoftbox([-8.8, 5.4, -5.8], [0, 0.8, 0], [11, 3.0], [0.38, 0.44, 0.54], 0.70);
    // Subtle front-left low-output accent just enough to read bronze lettering & key bevels
    addSoftbox([-8.2, 4.2, 6.2], [0, 0.75, 0.8], [7, 2.8], [0.30, 0.32, 0.36], 0.75);
  } else {
    const addPanel = (
      pos: [number, number, number],
      rot: [number, number, number],
      size: [number, number, number],
      color: [number, number, number]
    ) => {
      const geo = new THREE.BoxGeometry(...size);
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...color) });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...pos);
      mesh.rotation.set(...rot);
      studio.add(mesh);
      disposables.push(geo, mat);
    };

    // Overhead narrow warm key ribbon tracing across the open lid & curved treble bentside
    addPanel([2.4, 6.2, 2.2], [0.22, -0.35, -0.18], [9.5, 0.2, 1.35], [2.8, 2.35, 1.75]);
    // Cool rim strip on far side separating black lacquer silhouette from obsidian void
    addPanel([-5.2, 4.8, -3.2], [-0.15, 0.45, 0.28], [8.5, 0.2, 1.0], [1.45, 1.72, 2.25]);
    // Warm champagne side bounce sculpting the S-curve treble waist
    addPanel([7.2, 2.0, -0.8], [0, 0, 0], [0.35, 2.6, 6.5], [2.1, 1.65, 0.95]);
    // Subtle front-left soft vertical accent for bass cheek & brass fallboard logo
    addPanel([-6.2, 2.2, 3.6], [0, -0.45, 0], [0.35, 2.2, 4.2], [1.35, 1.25, 1.1]);
    // Soft overhead dome bounce for gold cast-iron harp & strings
    addPanel([0, 7.8, 0], [0, 0, 0], [4.5, 0.2, 4.5], [0.62, 0.56, 0.46]);
  }

  const rt = pmrem.fromScene(studio, isYamahaCfx ? 0.055 : 0.035);
  disposables.forEach((d) => d.dispose());
  pmrem.dispose();

  return rt.texture;
}

export function StudioEnvironment({
  isSoftwareGl,
  pianoId = 'steinway-model-d',
  lighting = DEFAULT_LIGHTING,
}: StudioEnvironmentProps) {
  const { gl, scene } = useThree();
  const isYamahaCfx = pianoId === 'yamaha-cfx';

  const floorTex = useMemo(
    () => createShowroomFloorTextures(gl.capabilities.getMaxAnisotropy()),
    [gl]
  );

  useEffect(() => {
    const envTexture = buildShowroomEnvMap(gl, isYamahaCfx);
    const prevEnv = scene.environment;
    scene.environment = envTexture;
    return () => {
      scene.environment = prevEnv;
      envTexture.dispose();
    };
  }, [gl, scene, isYamahaCfx]);

  useEffect(() => {
    return () => {
      floorTex.colorMap.dispose();
      floorTex.roughnessMap.dispose();
      floorTex.contactMap.dispose();
      floorTex.alphaMap.dispose();
    };
  }, [floorTex]);

  return (
    <group name="studio-environment">
      <color attach="background" args={['#070709']} />
      <fogExp2 attach="fog" args={['#070709', 0.088]} />

      {/* Zero-reflection pure diffuse lift for Yamaha CFX so flat dark planes separate cleanly */}
      {isYamahaCfx && <ambientLight color="#d8e0eb" intensity={0.28} />}

      {/* Neutral sky/ground hemisphere fill (cool-graphite ground keeps matte lid underside crisp without dusty gray top faces) */}
      <hemisphereLight
        args={[
          isYamahaCfx ? '#9fb0c4' : '#a4b2c7',
          isYamahaCfx ? '#7a828f' : '#201d1a',
          isYamahaCfx ? 0.88 : 0.34,
        ]}
      />

      {/* Cinema key light (high raking angle for Yamaha CFX so flat faces stay crisp & glare-free) */}
      <directionalLight
        position={isYamahaCfx ? [5.2, 8.6, 1.2] : [4.6, 5.8, 4.2]}
        intensity={isYamahaCfx ? 1.28 : 2.45}
        color={lighting.keyLightColor}
        castShadow={!isSoftwareGl}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={18}
        shadow-camera-left={-2.8}
        shadow-camera-right={2.8}
        shadow-camera-top={2.8}
        shadow-camera-bottom={-2.8}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />

      {/* Rim backlight delineating sharp lid & bentside silhouette */}
      <directionalLight
        position={[-4.8, 6.2, -5.0]}
        intensity={isYamahaCfx ? 0.68 : 1.18}
        color={lighting.rimLightColor}
      />

      {/* Restrained cool fill separating matte black inner lid & leather bench textures */}
      <directionalLight
        position={[-5.6, 3.2, 2.8]}
        intensity={isYamahaCfx ? 0.72 : 0.46}
        color={lighting.fillLightColor}
      />

      {/* Focused low-glare overhead pool centered over keys & cast-iron harp */}
      <spotLight
        position={isYamahaCfx ? [0.6, 4.4, -0.2] : [2.0, 4.2, 1.9]}
        angle={isYamahaCfx ? 0.52 : 0.46}
        penumbra={isYamahaCfx ? 0.96 : 0.88}
        intensity={isYamahaCfx ? 4.8 : 11}
        distance={10}
        decay={2}
        color={lighting.spotLightColor}
      />

      {/* Velvet matte obsidian gallery stage fading invisibly into darkness */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        receiveShadow={!isSoftwareGl}
        name="showroom-floor"
      >
        <circleGeometry args={[12, 80]} />
        <meshStandardMaterial
          color={isYamahaCfx ? '#66686e' : '#ffffff'}
          map={floorTex.colorMap}
          alphaMap={floorTex.alphaMap}
          roughnessMap={floorTex.roughnessMap}
          roughness={0.96}
          metalness={0.0}
          envMapIntensity={isYamahaCfx ? 0.03 : 0.06}
          transparent
        />
      </mesh>

      {/* Subtle brushed champagne-gold inlaid showroom plinth ring framing piano & bench */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0.14]} name="gold-floor-ring">
        <ringGeometry args={[2.46, 2.478, 128]} />
        <meshStandardMaterial
          color={lighting.floorRingColor}
          metalness={0.92}
          roughness={0.28}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
          envMapIntensity={0.95}
        />
      </mesh>

      {/* Faint secondary architectural ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0.14]} name="gold-floor-ring-outer">
        <ringGeometry args={[2.86, 2.872, 128]} />
        <meshStandardMaterial
          color="#6f5f42"
          metalness={0.8}
          roughness={0.45}
          transparent
          opacity={0.35}
          depthWrite={false}
        />
      </mesh>

      {/* Grounded radial contact shadow beneath piano & artist bench */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[-0.04, 0.004, 0.12]}
        scale={[1.12, 1.78, 1]}
        name="contact-shadow-disc"
      >
        <planeGeometry args={[2.45, 2.45]} />
        <meshBasicMaterial
          map={floorTex.contactMap}
          transparent
          opacity={0.85}
          depthWrite={false}
        />
      </mesh>

      {!isSoftwareGl && (
        <ContactShadows
          position={[0, 0.005, 0]}
          opacity={0.62}
          scale={7.2}
          blur={2.0}
          far={2.6}
          resolution={512}
          frames={1}
          color="#000000"
        />
      )}
    </group>
  );
}
