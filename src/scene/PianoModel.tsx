import { useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { PIANO_MODEL_URL } from './pianoConfig';

interface PianoModelProps {
  isSoftwareGl: boolean;
  modelUrl?: string;
}

/**
 * Loads the Blender-authored Steinway & Sons Model D GLB and tunes PBR clearcoat/metallic
 * response so studio softbox strips glide richly across the black lacquer and brass harp.
 */
export function PianoModel({ isSoftwareGl, modelUrl = PIANO_MODEL_URL }: PianoModelProps) {
  const gltf = useGLTF(modelUrl);

  const clonedScene = useMemo(() => {
    const root = gltf.scene.clone(true);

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
        // Deep jet-black high-polish Steinway polyester lacquer with crisp studio ribbons
        const phys = new THREE.MeshPhysicalMaterial({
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

      if (matName.includes('Brass')) {
        cloned.color = new THREE.Color('#d4a84f');
        cloned.metalness = 0.96;
        cloned.roughness = 0.19;
        cloned.envMapIntensity = 1.25;
      } else if (matName.includes('Plate_GoldBronze')) {
        cloned.color = new THREE.Color('#c89c4c');
        cloned.metalness = 0.80;
        cloned.roughness = 0.34;
        cloned.envMapIntensity = 0.92;
      } else if (matName.includes('Strings_Steel')) {
        cloned.metalness = 0.96;
        cloned.roughness = 0.22;
        cloned.envMapIntensity = 1.1;
      } else if (matName.includes('Strings_Copper')) {
        cloned.metalness = 0.92;
        cloned.roughness = 0.28;
        cloned.envMapIntensity = 1.05;
      } else if (matName.includes('Soundboard_Spruce')) {
        cloned.roughness = 0.48;
        cloned.metalness = 0.0;
        cloned.envMapIntensity = 0.42;
      } else if (matName.includes('Key_Ivory')) {
        cloned.color = new THREE.Color('#ede7da');
        cloned.roughness = 0.24;
        cloned.metalness = 0.0;
        cloned.envMapIntensity = 0.48;
      } else if (matName.includes('Felt_Crimson')) {
        cloned.roughness = 0.96;
        cloned.metalness = 0.0;
        cloned.envMapIntensity = 0.22;
      } else if (matName.includes('Ebony_Satin')) {
        cloned.color = new THREE.Color('#141315');
        cloned.roughness = 0.56;
        cloned.envMapIntensity = 0.35;
      } else if (matName.includes('Bench_Leather')) {
        cloned.color = new THREE.Color('#191716');
        cloned.metalness = 0.02;
        cloned.roughness = 0.44;
        cloned.envMapIntensity = 0.58;
      } else {
        cloned.envMapIntensity = 0.55;
      }

      obj.material = cloned;
    });

    return root;
  }, [gltf.scene, isSoftwareGl]);

  useEffect(() => {
    return () => {
      clonedScene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
    };
  }, [clonedScene]);

  return <primitive object={clonedScene} name="steinway-model-d-root" />;
}

useGLTF.preload(PIANO_MODEL_URL);
