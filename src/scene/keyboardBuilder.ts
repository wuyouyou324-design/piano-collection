import * as THREE from 'three';
import { buildAllPianoKeysMeta, type PianoKeyMeta } from '../audio/pianoSamples';

export interface InteractiveKeyEntry {
  meta: PianoKeyMeta;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  restEmissive: THREE.Color;
  restRotationX: number;
  maxDipRadians: number;
  currentDip: number;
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

/**
 * Replaces the merged Keys_White_52 and Keys_Black_36 meshes inside the loaded GLB clone
 * with 88 individual, rear-pivoted key meshes (A0–C8) so each key animates and raycasts
 * independently while preserving the exact authored Steinway Model D geometry and materials.
 */
export function buildInteractiveKeys(root: THREE.Object3D): {
  keysByMidi: Map<number, InteractiveKeyEntry>;
  entries: InteractiveKeyEntry[];
  disposableGeometries: THREE.BufferGeometry[];
  disposableMaterials: THREE.Material[];
} {
  const keysByMidi = new Map<number, InteractiveKeyEntry>();
  const entries: InteractiveKeyEntry[] = [];
  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];

  const { whites, blacks } = buildAllPianoKeysMeta();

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
      mesh.userData = { midi: meta.midi, noteName: meta.noteName, isBlack: meta.isBlack };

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
      };
      keysByMidi.set(meta.midi, entry);
      entries.push(entry);
      disposableGeometries.push(geo);
      disposableMaterials.push(keyMat);
    }

    sourceObj.parent.add(group);
    sourceObj.parent.remove(sourceObj);
  };

  processGroup('Keys_White_52', whites, WHITE_DIP_RAD);
  processGroup('Keys_Black_36', blacks, BLACK_DIP_RAD);

  return { keysByMidi, entries, disposableGeometries, disposableMaterials };
}
