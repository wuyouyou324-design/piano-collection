import * as THREE from 'three';
import {
  buildAllPianoKeysMeta,
  buildExtraBassKeysMeta,
  type PianoKeyMeta,
} from '../audio/pianoSamples';

export interface InteractiveKeyEntry {
  meta: PianoKeyMeta;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  restEmissive: THREE.Color;
  restRotationX: number;
  maxDipRadians: number;
  currentDip: number;
  /** Local X center within the Keyboard_88 group for touch-friendly nearest-key lookup. */
  centerX: number;
}

const WHITE_DIP_RAD = 0.072; // ~4.1 deg (~10.8 mm front travel on Steinway D)
const BLACK_DIP_RAD = 0.078; // ~4.5 deg (~7.4 mm front travel)

/**
 * Partition an indexed BufferGeometry into disjoint connected components using Union-Find.
 * Preserves position, normal, and uv attributes exactly as authored in the GLB.
 */
function splitGeometryIntoComponents(geometry: THREE.BufferGeometry): THREE.BufferGeometry[] {
  const posAttr = geometry.getAttribute('position');
  const normAttr = geometry.getAttribute('normal');
  const uvAttr = geometry.getAttribute('uv');
  const indexAttr = geometry.getIndex();

  if (!posAttr || !indexAttr) {
    return [];
  }

  const vertexCount = posAttr.count;
  const parent = new Int32Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) {
    parent[i] = i;
  }

  const find = (x: number): number => {
    let root = x;
    while (parent[root] !== root) {
      root = parent[root];
    }
    while (parent[x] !== root) {
      const next = parent[x];
      parent[x] = root;
      x = next;
    }
    return root;
  };

  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) {
      parent[ra] = rb;
    }
  };

  // Weld coincident 3D positions (0.1 mm tolerance) so Blender-exported split-normal
  // bevel/cap faces of the same key stay united as one solid key mesh (52 white, 36 black).
  const firstVertexByPos = new Map<string, number>();
  for (let v = 0; v < vertexCount; v++) {
    const qx = Math.round(posAttr.getX(v) * 10000);
    const qy = Math.round(posAttr.getY(v) * 10000);
    const qz = Math.round(posAttr.getZ(v) * 10000);
    const key = `${qx},${qy},${qz}`;
    const prev = firstVertexByPos.get(key);
    if (prev !== undefined) {
      union(v, prev);
    } else {
      firstVertexByPos.set(key, v);
    }
  }

  const indices = indexAttr.array;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i];
    const b = indices[i + 1];
    const c = indices[i + 2];
    union(a, b);
    union(b, c);
  }

  const compVerts = new Map<number, number[]>();
  for (let v = 0; v < vertexCount; v++) {
    const root = find(v);
    let list = compVerts.get(root);
    if (!list) {
      list = [];
      compVerts.set(root, list);
    }
    list.push(v);
  }

  const compIndices = new Map<number, number[]>();
  for (let i = 0; i < indices.length; i += 3) {
    const root = find(indices[i]);
    let list = compIndices.get(root);
    if (!list) {
      list = [];
      compIndices.set(root, list);
    }
    list.push(indices[i], indices[i + 1], indices[i + 2]);
  }

  const parts: Array<{ avgX: number; geometry: THREE.BufferGeometry }> = [];

  compVerts.forEach((verts, root) => {
    const rawTris = compIndices.get(root);
    if (!rawTris || rawTris.length === 0) {
      return;
    }

    const remap = new Map<number, number>();
    const newPos = new Float32Array(verts.length * 3);
    const newNorm = normAttr ? new Float32Array(verts.length * 3) : null;
    const newUv = uvAttr ? new Float32Array(verts.length * 2) : null;
    let sumX = 0;

    for (let i = 0; i < verts.length; i++) {
      const oldIdx = verts[i];
      remap.set(oldIdx, i);
      const x = posAttr.getX(oldIdx);
      const y = posAttr.getY(oldIdx);
      const z = posAttr.getZ(oldIdx);
      sumX += x;
      newPos[i * 3] = x;
      newPos[i * 3 + 1] = y;
      newPos[i * 3 + 2] = z;

      if (newNorm && normAttr) {
        newNorm[i * 3] = normAttr.getX(oldIdx);
        newNorm[i * 3 + 1] = normAttr.getY(oldIdx);
        newNorm[i * 3 + 2] = normAttr.getZ(oldIdx);
      }
      if (newUv && uvAttr) {
        newUv[i * 2] = uvAttr.getX(oldIdx);
        newUv[i * 2 + 1] = uvAttr.getY(oldIdx);
      }
    }

    const newIndices = new Uint16Array(rawTris.length);
    for (let i = 0; i < rawTris.length; i++) {
      newIndices[i] = remap.get(rawTris[i]) ?? 0;
    }

    const partGeo = new THREE.BufferGeometry();
    partGeo.setAttribute('position', new THREE.BufferAttribute(newPos, 3));
    if (newNorm) {
      partGeo.setAttribute('normal', new THREE.BufferAttribute(newNorm, 3));
    } else {
      partGeo.computeVertexNormals();
    }
    if (newUv) {
      partGeo.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
    }
    partGeo.setIndex(new THREE.BufferAttribute(newIndices, 1));
    partGeo.computeBoundingBox();
    partGeo.computeBoundingSphere();

    parts.push({ avgX: sumX / verts.length, geometry: partGeo });
  });

  // Sort bass (-X) to treble (+X)
  parts.sort((a, b) => a.avgX - b.avgX);
  return parts.map((p) => p.geometry);
}

export function pickNearestKeyByLocalXZ(
  entries: ReadonlyArray<Pick<InteractiveKeyEntry, 'meta' | 'centerX'>>,
  localX: number,
  localZ: number,
  blackMaxZ: number
): number | null {
  if (entries.length === 0) {
    return null;
  }

  // On the rear half of the keybed, allow snapping to a black key when the tap lands close to its center
  if (localZ <= blackMaxZ + 0.012) {
    let nearestBlack: number | null = null;
    let bestBlackDist = Infinity;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (!e.meta.isBlack) {
        continue;
      }
      const d = Math.abs(localX - e.centerX);
      if (d < bestBlackDist) {
        bestBlackDist = d;
        nearestBlack = e.meta.midi;
      }
    }
    if (nearestBlack !== null && bestBlackDist <= 0.0082) {
      return nearestBlack;
    }
  }

  let nearestWhite: number | null = null;
  let bestWhiteDist = Infinity;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.meta.isBlack) {
      continue;
    }
    const d = Math.abs(localX - e.centerX);
    if (d < bestWhiteDist) {
      bestWhiteDist = d;
      nearestWhite = e.meta.midi;
    }
  }
  return nearestWhite;
}

/**
 * Replaces the merged Keys_White_52 and Keys_Black_36 meshes inside the loaded GLB clone
 * with 88 individual, rear-pivoted key meshes (A0–C8) so each key animates and raycasts
 * independently while preserving the exact authored Steinway Model D geometry and materials.
 */
export function buildInteractiveKeys(root: THREE.Object3D): {
  keysByMidi: Map<number, InteractiveKeyEntry>;
  entries: InteractiveKeyEntry[];
  hitBoxMesh: THREE.Mesh | null;
  blackMaxZ: number;
  disposableGeometries: THREE.BufferGeometry[];
  disposableMaterials: THREE.Material[];
} {
  const keysByMidi = new Map<number, InteractiveKeyEntry>();
  const entries: InteractiveKeyEntry[] = [];
  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];

  const { whites, blacks } = buildAllPianoKeysMeta();
  const { naturals: extraBassNaturals, sharps: extraBassSharps } = buildExtraBassKeysMeta();

  let keyboardParent: THREE.Object3D | null = null;
  const combinedBox = new THREE.Box3();
  let hasBounds = false;
  let blackMaxZ = 1.153;

  const processGroup = (
    meshName: string,
    metas: PianoKeyMeta[],
    maxDipRadians: number
  ) => {
    const sourceObj = root.getObjectByName(meshName);
    if (!(sourceObj instanceof THREE.Mesh) || !sourceObj.parent) {
      return;
    }
    const baseMaterial = sourceObj.material;
    if (!(baseMaterial instanceof THREE.MeshStandardMaterial)) {
      return;
    }

    const parts = splitGeometryIntoComponents(sourceObj.geometry);
    if (parts.length !== metas.length) {
      // Safety fallback: leave original untouched if geometry doesn't match expected key count
      parts.forEach((g) => g.dispose());
      return;
    }

    keyboardParent = sourceObj.parent;

    const group = new THREE.Group();
    group.name = `${meshName}_Interactive`;
    group.position.copy(sourceObj.position);
    group.rotation.copy(sourceObj.rotation);
    group.scale.copy(sourceObj.scale);

    for (let i = 0; i < parts.length; i++) {
      const geo = parts[i];
      const meta = metas[i];
      const box = geo.boundingBox ?? new THREE.Box3().setFromBufferAttribute(
        geo.getAttribute('position') as THREE.BufferAttribute
      );
      combinedBox.union(box);
      hasBounds = true;
      if (meta.isBlack && i === 0) {
        blackMaxZ = box.max.z;
      }

      // Anchor pivot at rear edge (minZ) and top surface (maxY) so +rotation.x dips front downward
      const pivotX = (box.min.x + box.max.x) * 0.5;
      const pivotY = box.max.y;
      const pivotZ = box.min.z;
      geo.translate(-pivotX, -pivotY, -pivotZ);
      geo.computeBoundingBox();
      geo.computeBoundingSphere();

      const keyMat = baseMaterial.clone();
      keyMat.name = `${baseMaterial.name}_${meta.noteName}`;

      const mesh = new THREE.Mesh(geo, keyMat);
      mesh.name = `Key_${meta.noteName}`;
      mesh.castShadow = sourceObj.castShadow;
      mesh.receiveShadow = sourceObj.receiveShadow;
      mesh.userData = {
        midi: meta.midi,
        noteName: meta.noteName,
        isBlack: meta.isBlack,
        isExtraBass: Boolean(meta.isExtraBass),
      };

      const pivot = new THREE.Group();
      pivot.name = `KeyPivot_${meta.noteName}`;
      pivot.position.set(pivotX, pivotY, pivotZ);
      pivot.add(mesh);

      group.add(pivot);

      const entry: InteractiveKeyEntry = {
        meta,
        pivot,
        mesh,
        material: keyMat,
        restEmissive: keyMat.emissive.clone(),
        restRotationX: 0,
        maxDipRadians,
        currentDip: 0,
        centerX: pivotX,
      };
      keysByMidi.set(meta.midi, entry);
      entries.push(entry);
      disposableGeometries.push(geo);
      disposableMaterials.push(keyMat);
    }

    sourceObj.parent.add(group);
    sourceObj.parent.remove(sourceObj);
  };

  processGroup('Keys_BassNatural_5', extraBassNaturals, WHITE_DIP_RAD);
  processGroup('Keys_BassSharp_4', extraBassSharps, BLACK_DIP_RAD);
  processGroup('Keys_White_52', whites, WHITE_DIP_RAD);
  processGroup('Keys_Black_36', blacks, BLACK_DIP_RAD);

  // Create a slightly padded invisible touch hit-box over the 88 keys so mobile thumbs never miss
  let hitBoxMesh: THREE.Mesh | null = null;
  if (keyboardParent && hasBounds) {
    const padX = 0.03;
    const padYTop = 0.03;
    const padYBot = 0.02;
    const padZRear = 0.035;
    const padZFront = 0.045;

    const width = (combinedBox.max.x - combinedBox.min.x) + padX * 2;
    const height = (combinedBox.max.y - combinedBox.min.y) + padYTop + padYBot;
    const depth = (combinedBox.max.z - combinedBox.min.z) + padZRear + padZFront;

    const hitGeo = new THREE.BoxGeometry(width, height, depth);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
      side: THREE.DoubleSide,
    });
    hitBoxMesh = new THREE.Mesh(hitGeo, hitMat);
    hitBoxMesh.name = 'Keyboard_Touch_HitBox';
    hitBoxMesh.position.set(
      (combinedBox.min.x + combinedBox.max.x) * 0.5,
      (combinedBox.min.y - padYBot + combinedBox.max.y + padYTop) * 0.5,
      (combinedBox.min.z - padZRear + combinedBox.max.z + padZFront) * 0.5
    );
    (keyboardParent as THREE.Object3D).add(hitBoxMesh);
    disposableGeometries.push(hitGeo);
    disposableMaterials.push(hitMat);
  }

  return { keysByMidi, entries, hitBoxMesh, blackMaxZ, disposableGeometries, disposableMaterials };
}
