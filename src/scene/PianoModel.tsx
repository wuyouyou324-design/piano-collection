import { type MutableRefObject, useEffect, useMemo, useRef } from 'react';
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { PIANO_MODEL_URL } from './pianoConfig';
import { buildInteractiveKeys, pickNearestKeyByLocalXZ } from './keyboardBuilder';
import { createYamahaSurfaceTextures } from './pbrTextures';

interface PianoModelProps {
  isSoftwareGl: boolean;
  pianoId?: string;
  modelUrl?: string;
  playMode: boolean;
  activeMidisRef: MutableRefObject<Set<number>>;
  keyVersionRef: MutableRefObject<number>;
  onKeyDownNote: (midi: number, velocity?: number) => void;
  onKeyUpNote: (midi: number) => void;
}

const WHITE_ACTIVE_EMISSIVE = new THREE.Color('#2c2112');
const BLACK_ACTIVE_EMISSIVE = new THREE.Color('#3d2c15');
const EXTRA_BASS_ACTIVE_EMISSIVE = new THREE.Color('#6b4718');
const _localHitPoint = new THREE.Vector3();

/**
 * Loads a Blender-authored concert grand GLB, tunes PBR clearcoat/matte/metallic
 * response for Steinway & Sons Model D, Yamaha CFX, and Bösendorfer 290 Imperial,
 * and splits all 88 or 97 keys into individually playable, rear-pivoted meshes.
 */
export function PianoModel({
  isSoftwareGl,
  pianoId = 'steinway-model-d',
  modelUrl = PIANO_MODEL_URL,
  playMode,
  activeMidisRef,
  onKeyDownNote,
  onKeyUpNote,
}: PianoModelProps) {
  const gltf = useGLTF(modelUrl);
  const { invalidate, gl, camera } = useThree();

  // Track which MIDI note each active pointer pressed so dragging off a key still releases cleanly
  const pointerNotesRef = useRef(new Map<number, number>());
  const showcaseTapRef = useRef<{ pointerId: number; midi: number; x: number; y: number; timer: number } | null>(null);
  const playModeRef = useRef(playMode);
  playModeRef.current = playMode;
  const onKeyDownRef = useRef(onKeyDownNote);
  onKeyDownRef.current = onKeyDownNote;
  const onKeyUpRef = useRef(onKeyUpNote);
  onKeyUpRef.current = onKeyUpNote;

  const {
    clonedScene,
    keyEntries,
    keyMeshes,
    hitBoxMesh,
    blackMaxZ,
    surfaceTextures,
    disposableGeometries,
    disposableMaterials,
  } = useMemo(() => {
    const root = gltf.scene.clone(true);
    const isYamahaCfx = pianoId === 'yamaha-cfx';
    const isBosendorfer = pianoId === 'bosendorfer-imperial-290';
    const maxAniso = gl.capabilities.getMaxAnisotropy();
    const textures = isYamahaCfx ? createYamahaSurfaceTextures(maxAniso) : null;

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) {
        return;
      }
      obj.castShadow = !isSoftwareGl;
      obj.receiveShadow = !isSoftwareGl;

      const mat = obj.material;
      if (!(mat instanceof THREE.MeshStandardMaterial)) {
        return;
      }

      const cloned = mat.clone();
      const matName = cloned.name || '';

      if (matName.includes('Ebony_Gloss')) {
        // Dispose unused standard clone before substituting physical lacquer material
        cloned.dispose();
        const phys = isYamahaCfx
          ? new THREE.MeshPhysicalMaterial({
              name: matName,
              color: new THREE.Color('#0f1116'),
              metalness: 0.0,
              roughness: 0.16,
              roughnessMap: textures?.lacquerRoughness ?? null,
              clearcoat: 0.28,
              clearcoatRoughness: 0.12,
              envMapIntensity: 0.18,
              reflectivity: 0.22,
            })
          : new THREE.MeshPhysicalMaterial({
              name: matName,
              color: new THREE.Color('#040406'),
              metalness: 0.0,
              roughness: 0.11,
              clearcoat: 1.0,
              clearcoatRoughness: 0.055,
              envMapIntensity: 0.56,
              reflectivity: 0.68,
            });
        obj.material = phys;
        return;
      }

      if (matName.includes('Ebony_MatteLid')) {
        // Authentic Yamaha CFX anti-glare matte-satin charcoal wood underside & prop stick (no clearcoat)
        cloned.color = new THREE.Color('#2d3038');
        cloned.metalness = 0.0;
        cloned.roughness = 1.0;
        if (textures) {
          cloned.roughnessMap = textures.woodGrainRoughness;
          cloned.bumpMap = textures.woodGrainBump;
          cloned.bumpScale = 0.0038;
        } else {
          cloned.roughness = 0.84;
        }
        cloned.envMapIntensity = 0.14;
      } else if (matName.includes('Brass_Bronze')) {
        // Refined brushed bronze-gold Yamaha rim & fallboard lettering
        cloned.color = new THREE.Color('#bf904a');
        cloned.metalness = 0.88;
        cloned.roughness = isYamahaCfx ? 0.32 : 0.24;
        cloned.envMapIntensity = isYamahaCfx ? 0.96 : 1.18;
      } else if (matName.includes('Brass_Gold')) {
        // Warm Viennese antique-gold lettering, hinges & leg cuffs for Bösendorfer Imperial 290
        cloned.color = new THREE.Color('#d8ad4d');
        cloned.metalness = 0.94;
        cloned.roughness = 0.20;
        cloned.envMapIntensity = 1.28;
      } else if (matName.includes('Brass')) {
        cloned.color = new THREE.Color(isYamahaCfx ? '#caa252' : '#d4a84f');
        cloned.metalness = isYamahaCfx ? 0.90 : 0.96;
        cloned.roughness = isYamahaCfx ? 0.29 : 0.19;
        cloned.envMapIntensity = isYamahaCfx ? 0.92 : 1.25;
      } else if (matName.includes('Plate_GoldBronze')) {
        if (isYamahaCfx && textures) {
          // Yamaha V-Pro vacuum-molded champagne-bronze sand-cast iron texture
          cloned.color = new THREE.Color('#cfb474');
          cloned.metalness = 0.78;
          cloned.roughness = 1.0;
          cloned.roughnessMap = textures.castPlateRoughness;
          cloned.bumpMap = textures.castPlateBump;
          cloned.bumpScale = 0.0032;
          cloned.envMapIntensity = 0.78;
        } else {
          cloned.color = new THREE.Color('#c89c4c');
          cloned.metalness = 0.80;
          cloned.roughness = 0.34;
          cloned.envMapIntensity = 0.92;
        }
      } else if (matName.includes('Strings_Steel')) {
        cloned.metalness = 0.92;
        cloned.roughness = isYamahaCfx ? 0.30 : 0.22;
        cloned.envMapIntensity = isYamahaCfx ? 0.86 : 1.1;
      } else if (matName.includes('Strings_Copper')) {
        cloned.metalness = 0.88;
        cloned.roughness = isYamahaCfx ? 0.34 : 0.28;
        cloned.envMapIntensity = isYamahaCfx ? 0.84 : 1.05;
      } else if (matName.includes('TuningPins_Nickel')) {
        cloned.metalness = 0.90;
        cloned.roughness = isYamahaCfx ? 0.32 : 0.24;
        cloned.envMapIntensity = isYamahaCfx ? 0.82 : 1.05;
      } else if (matName.includes('Soundboard_Spruce')) {
        cloned.roughness = isYamahaCfx ? 0.64 : 0.48;
        cloned.metalness = 0.0;
        cloned.envMapIntensity = isYamahaCfx ? 0.30 : 0.42;
      } else if (matName.includes('Key_BassNatural')) {
        // Bösendorfer 290 Imperial extra 5 sub-bass natural keys (C0–G0):
        // rich satin dark charcoal-ebony with crisp sheen so each key reads clearly beside A0 & sharps
        cloned.color = new THREE.Color('#2c2825');
        cloned.roughness = 0.28;
        cloned.metalness = 0.04;
        cloned.envMapIntensity = 0.72;
      } else if (matName.includes('Key_BassSharp')) {
        // Bösendorfer 290 Imperial extra 4 raised sub-bass sharp keys (C#0–G#0)
        cloned.color = new THREE.Color('#0e0e11');
        cloned.roughness = 0.58;
        cloned.metalness = 0.0;
        cloned.envMapIntensity = 0.28;
      } else if (matName.includes('Key_Ivory')) {
        if (isYamahaCfx && textures) {
          // Authentic moisture-absorbing matte-satin Ivorite white keys
          cloned.color = new THREE.Color('#eae3d4');
          cloned.roughness = 1.0;
          cloned.roughnessMap = textures.ivoriteRoughness;
          cloned.metalness = 0.0;
          cloned.envMapIntensity = 0.28;
        } else {
          cloned.color = new THREE.Color(isBosendorfer ? '#efe8d9' : '#ede7da');
          cloned.roughness = 0.24;
          cloned.metalness = 0.0;
          cloned.envMapIntensity = 0.48;
        }
      } else if (matName.includes('Hammer_Felt')) {
        cloned.color = new THREE.Color('#ece6da');
        cloned.roughness = 0.96;
        cloned.metalness = 0.0;
        cloned.envMapIntensity = 0.18;
      } else if (matName.includes('Felt_Crimson')) {
        cloned.roughness = 0.97;
        cloned.metalness = 0.0;
        cloned.envMapIntensity = 0.18;
      } else if (matName.includes('Iron_Matte')) {
        cloned.color = new THREE.Color(isYamahaCfx ? '#2a2d34' : '#202024');
        cloned.metalness = 0.42;
        cloned.roughness = 0.68;
        cloned.envMapIntensity = isYamahaCfx ? 0.20 : 0.28;
      } else if (matName.includes('Ebony_Satin')) {
        if (isYamahaCfx && textures) {
          // Satin ebony wood grain for perforated music desk, black keys, and trim
          cloned.color = new THREE.Color('#1c1f24');
          cloned.metalness = 0.0;
          cloned.roughness = 0.90;
          cloned.roughnessMap = textures.woodGrainRoughness;
          cloned.bumpMap = textures.woodGrainBump;
          cloned.bumpScale = 0.0022;
          cloned.envMapIntensity = 0.16;
        } else {
          cloned.color = new THREE.Color('#141315');
          cloned.roughness = 0.56;
          cloned.envMapIntensity = 0.35;
        }
      } else if (matName.includes('Bench_Leather')) {
        if (isYamahaCfx && textures) {
          // Supple pebbled matte-satin neutral concert black leather (no muddy brown cast)
          cloned.color = new THREE.Color('#1e2024');
          cloned.metalness = 0.0;
          cloned.roughness = 1.0;
          cloned.roughnessMap = textures.leatherRoughness;
          cloned.bumpMap = textures.leatherBump;
          cloned.bumpScale = 0.0055;
          cloned.envMapIntensity = 0.15;
        } else {
          cloned.color = new THREE.Color('#191716');
          cloned.metalness = 0.02;
          cloned.roughness = 0.44;
          cloned.envMapIntensity = 0.58;
        }
      } else {
        cloned.envMapIntensity = isYamahaCfx ? 0.36 : 0.55;
      }

      obj.material = cloned;
    });

    const split = buildInteractiveKeys(root);
    return {
      clonedScene: root,
      keyEntries: split.entries,
      keyMeshes: split.entries.map((entry) => entry.mesh),
      hitBoxMesh: split.hitBoxMesh,
      blackMaxZ: split.blackMaxZ,
      surfaceTextures: textures,
      disposableGeometries: split.disposableGeometries,
      disposableMaterials: split.disposableMaterials,
    };
  }, [gltf.scene, isSoftwareGl, pianoId, gl]);

  // Dispose cloned materials, procedural textures, and split key geometries on unmount / model change
  useEffect(() => {
    document.body.dataset.interactiveKeyCount = String(keyEntries.length);
    const keyMatSet = new Set<THREE.Material>(disposableMaterials);
    return () => {
      clonedScene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => {
              if (!keyMatSet.has(m)) {
                m.dispose();
              }
            });
          } else if (obj.material && !keyMatSet.has(obj.material)) {
            obj.material.dispose();
          }
        }
      });
      disposableMaterials.forEach((m) => m.dispose());
      disposableGeometries.forEach((g) => g.dispose());
      surfaceTextures?.dispose();
    };
  }, [clonedScene, keyEntries.length, disposableGeometries, disposableMaterials, surfaceTextures]);

  // Capture-phase pointer interception in Play Mode blocks OrbitControls (same domElement listener!)
  // ONLY when pressing directly on a key or the padded keyboard touch zone.
  useEffect(() => {
    const dom = gl.domElement;
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    const pickKeyMidi = (clientX: number, clientY: number, allowPaddedHitBox: boolean): number | null => {
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return null;
      }
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);

      const exactHits = raycaster.intersectObjects(keyMeshes, false);
      if (exactHits.length > 0) {
        const midi = exactHits[0].object.userData?.midi;
        if (typeof midi === 'number') {
          return midi;
        }
      }

      // On mobile/touch or Play Mode, fall back to the slightly padded invisible keyboard box
      // so thumbs tapping near a thin key still trigger the nearest real key instead of orbiting
      if (allowPaddedHitBox && hitBoxMesh && hitBoxMesh.parent) {
        const boxHits = raycaster.intersectObject(hitBoxMesh, false);
        if (boxHits.length > 0) {
          _localHitPoint.copy(boxHits[0].point);
          hitBoxMesh.parent.worldToLocal(_localHitPoint);
          return pickNearestKeyByLocalXZ(keyEntries, _localHitPoint.x, _localHitPoint.z, blackMaxZ);
        }
      }

      return null;
    };

    const onCapturePointerDown = (e: PointerEvent) => {
      if (!playModeRef.current) {
        return;
      }
      if (e.pointerType === 'mouse' && e.button !== 0) {
        return;
      }
      const midi = pickKeyMidi(e.clientX, e.clientY, true);
      if (midi === null) {
        return;
      }
      // CRITICAL: stopImmediatePropagation blocks OrbitControls' listener attached to the SAME domElement
      e.stopImmediatePropagation();
      e.stopPropagation();
      if (e.cancelable) {
        e.preventDefault();
      }

      const prev = pointerNotesRef.current.get(e.pointerId);
      if (prev !== undefined && prev !== midi) {
        onKeyUpRef.current(prev);
      }
      pointerNotesRef.current.set(e.pointerId, midi);
      onKeyDownRef.current(midi, 0.88);
      invalidate();
    };

    const onCapturePointerMove = (e: PointerEvent) => {
      if (!playModeRef.current) {
        return;
      }
      const currentMidi = pointerNotesRef.current.get(e.pointerId);
      if (currentMidi === undefined) {
        return;
      }
      // Pointer is actively playing keys: never let OrbitControls rotate while sliding across keys
      e.stopImmediatePropagation();
      e.stopPropagation();
      if (e.cancelable) {
        e.preventDefault();
      }
      const nextMidi = pickKeyMidi(e.clientX, e.clientY, true);
      if (nextMidi !== null && nextMidi !== currentMidi) {
        onKeyUpRef.current(currentMidi);
        pointerNotesRef.current.set(e.pointerId, nextMidi);
        onKeyDownRef.current(nextMidi, 0.82);
        invalidate();
      }
    };

    const onCaptureTouchStart = (e: TouchEvent) => {
      if (!playModeRef.current || e.touches.length !== 1) {
        return;
      }
      const touch = e.touches[0];
      const midi = pickKeyMidi(touch.clientX, touch.clientY, true);
      if (midi !== null && e.cancelable) {
        // Prevent mobile Safari/Chrome synthetic scrolling or touch-drag hijack over the keys
        e.preventDefault();
      }
    };

    const releasePointer = (pointerId: number) => {
      const midi = pointerNotesRef.current.get(pointerId);
      if (midi !== undefined) {
        pointerNotesRef.current.delete(pointerId);
        onKeyUpRef.current(midi);
        invalidate();
      }
      if (showcaseTapRef.current && showcaseTapRef.current.pointerId === pointerId) {
        showcaseTapRef.current = null;
      }
    };

    const onWindowPointerUp = (e: PointerEvent) => releasePointer(e.pointerId);
    const onWindowPointerCancel = (e: PointerEvent) => releasePointer(e.pointerId);

    dom.addEventListener('pointerdown', onCapturePointerDown, { capture: true, passive: false });
    dom.addEventListener('pointermove', onCapturePointerMove, { capture: true, passive: false });
    dom.addEventListener('touchstart', onCaptureTouchStart, { capture: true, passive: false });
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerCancel);
    return () => {
      dom.removeEventListener('pointerdown', onCapturePointerDown, { capture: true });
      dom.removeEventListener('pointermove', onCapturePointerMove, { capture: true });
      dom.removeEventListener('touchstart', onCaptureTouchStart, { capture: true });
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerCancel);
      if (showcaseTapRef.current) {
        window.clearTimeout(showcaseTapRef.current.timer);
      }
      dom.style.cursor = '';
    };
  }, [gl, camera, keyEntries, keyMeshes, hitBoxMesh, blackMaxZ, invalidate]);

  // Smooth rear-hinged key depression & return animation (zero React re-renders per frame)
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.08);
    const active = activeMidisRef.current;

    let anyMoving = false;
    const pressLambda = 34; // crisp mechanical key strike response
    const releaseLambda = 18; // natural felt/spring return

    for (let i = 0; i < keyEntries.length; i++) {
      const entry = keyEntries[i];
      const isDown = active.has(entry.meta.midi);
      const targetDip = isDown ? entry.maxDipRadians : 0;
      const diff = targetDip - entry.currentDip;

      if (Math.abs(diff) > 0.0004) {
        const lambda = isDown ? pressLambda : releaseLambda;
        if (isSoftwareGl) {
          // Snap crisply under on-demand software WebGL so screenshots accurately show depressed keys
          entry.currentDip = targetDip;
        } else {
          entry.currentDip += diff * (1 - Math.exp(-lambda * dt));
          anyMoving = true;
        }
        entry.pivot.rotation.x = entry.restRotationX + entry.currentDip;
      } else if (entry.currentDip !== targetDip) {
        entry.currentDip = targetDip;
        entry.pivot.rotation.x = entry.restRotationX + targetDip;
      }

      const targetEmissive = isDown
        ? entry.meta.isExtraBass
          ? EXTRA_BASS_ACTIVE_EMISSIVE
          : entry.meta.isBlack
            ? BLACK_ACTIVE_EMISSIVE
            : WHITE_ACTIVE_EMISSIVE
        : entry.restEmissive;
      if (!entry.material.emissive.equals(targetEmissive)) {
        entry.material.emissive.copy(targetEmissive);
      }
    }

    if (anyMoving) {
      invalidate();
    }
  });

  // In Showcase Mode, preserve full orbit/touch drag while still allowing quick clicks/taps on keys to play
  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (playModeRef.current) {
      return;
    }
    const midi = e.object.userData?.midi;
    if (typeof midi !== 'number') {
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') {
      return;
    }
    e.stopPropagation();
    showcaseTapRef.current = {
      pointerId: e.pointerId,
      midi,
      x: e.clientX,
      y: e.clientY,
      timer: 0,
    };
  };

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (playModeRef.current) {
      return;
    }
    const midi = e.object.userData?.midi;
    if (typeof midi !== 'number') {
      return;
    }
    const tap = showcaseTapRef.current;
    if (tap && tap.pointerId === e.pointerId) {
      showcaseTapRef.current = null;
      const moved = Math.hypot(e.clientX - tap.x, e.clientY - tap.y);
      if (moved < 8) {
        onKeyDownRef.current(tap.midi, 0.86);
        invalidate();
        tap.timer = window.setTimeout(() => {
          onKeyUpRef.current(tap.midi);
          invalidate();
        }, 420);
      }
    }
  };

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    if (typeof e.object.userData?.midi === 'number') {
      e.stopPropagation();
      gl.domElement.style.cursor = 'pointer';
    }
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    if (typeof e.object.userData?.midi === 'number') {
      gl.domElement.style.cursor = '';
    }
  };

  return (
    <primitive
      object={clonedScene}
      name={`${pianoId}-root`}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    />
  );
}
