import * as THREE from 'three';

export interface YamahaSurfaceTextures {
  leatherBump: THREE.CanvasTexture;
  leatherRoughness: THREE.CanvasTexture;
  woodGrainBump: THREE.CanvasTexture;
  woodGrainRoughness: THREE.CanvasTexture;
  castPlateBump: THREE.CanvasTexture;
  castPlateRoughness: THREE.CanvasTexture;
  lacquerRoughness: THREE.CanvasTexture;
  ivoriteRoughness: THREE.CanvasTexture;
  dispose: () => void;
}

/** Deterministic PRNG (Mulberry32) so procedural grain stays identical across sessions. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function configureTileable(tex: THREE.CanvasTexture, repeatX: number, repeatY: number, maxAniso: number) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates subtle tileable PBR bump & roughness maps for the Yamaha CFX so leather,
 * anti-glare matte wood, V-Pro sand-cast iron, Ivorite keys, and hand-rubbed ebony
 * lacquer read like authentic studio photography rather than plastic CG surfaces.
 */
export function createYamahaSurfaceTextures(maxAniso: number): YamahaSurfaceTextures {
  // 1. Pebbled matte-satin leather (for concert bench cushion)
  const leatherSize = 256;
  const lbCanvas = document.createElement('canvas');
  lbCanvas.width = leatherSize;
  lbCanvas.height = leatherSize;
  const lbCtx = lbCanvas.getContext('2d')!;
  const lrCanvas = document.createElement('canvas');
  lrCanvas.width = leatherSize;
  lrCanvas.height = leatherSize;
  const lrCtx = lrCanvas.getContext('2d')!;

  lbCtx.fillStyle = '#5c5c5c';
  lbCtx.fillRect(0, 0, leatherSize, leatherSize);
  lrCtx.fillStyle = 'rgb(208,208,208)'; // ~0.82 matte-satin base roughness
  lrCtx.fillRect(0, 0, leatherSize, leatherSize);

  const lRand = mulberry32(4109);
  for (let i = 0; i < 1650; i++) {
    const x = lRand() * leatherSize;
    const y = lRand() * leatherSize;
    const rx = 2.0 + lRand() * 3.4;
    const ry = 1.8 + lRand() * 3.0;
    const bumpVal = 112 + Math.floor(lRand() * 96);
    const roughVal = 180 + Math.floor(lRand() * 52); // 0.71 - 0.91 variation

    for (const ox of [-leatherSize, 0, leatherSize]) {
      for (const oy of [-leatherSize, 0, leatherSize]) {
        const px = x + ox;
        const py = y + oy;
        if (px < -10 || px > leatherSize + 10 || py < -10 || py > leatherSize + 10) continue;

        lbCtx.fillStyle = `rgba(${bumpVal},${bumpVal},${bumpVal},0.55)`;
        lbCtx.beginPath();
        lbCtx.ellipse(px, py, rx, ry, lRand() * Math.PI, 0, Math.PI * 2);
        lbCtx.fill();

        lrCtx.fillStyle = `rgba(${roughVal},${roughVal},${roughVal},0.48)`;
        lrCtx.beginPath();
        lrCtx.ellipse(px, py, rx * 1.15, ry * 1.15, 0, 0, Math.PI * 2);
        lrCtx.fill();
      }
    }
  }

  // Fine pore creases
  for (let i = 0; i < 140; i++) {
    const x = lRand() * leatherSize;
    const y = lRand() * leatherSize;
    const len = 8 + lRand() * 20;
    const ang = lRand() * Math.PI;
    lbCtx.strokeStyle = 'rgba(42,42,42,0.35)';
    lbCtx.lineWidth = 0.8;
    lbCtx.beginPath();
    lbCtx.moveTo(x, y);
    lbCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    lbCtx.stroke();
  }

  const leatherBump = configureTileable(new THREE.CanvasTexture(lbCanvas), 4.5, 3.5, maxAniso);
  const leatherRoughness = configureTileable(new THREE.CanvasTexture(lrCanvas), 4.5, 3.5, maxAniso);

  // 2. Fine brushed satin ebony wood grain (for matte inner lid, prop stick, music desk)
  const woodSize = 256;
  const wbCanvas = document.createElement('canvas');
  wbCanvas.width = woodSize;
  wbCanvas.height = woodSize;
  const wbCtx = wbCanvas.getContext('2d')!;
  const wrCanvas = document.createElement('canvas');
  wrCanvas.width = woodSize;
  wrCanvas.height = woodSize;
  const wrCtx = wrCanvas.getContext('2d')!;

  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, woodSize, woodSize);
  wrCtx.fillStyle = 'rgb(190,190,190)'; // ~0.75 anti-glare satin-matte
  wrCtx.fillRect(0, 0, woodSize, woodSize);

  const wRand = mulberry32(8217);
  for (let y = 0; y < woodSize; y++) {
    const wave = Math.sin((y / woodSize) * Math.PI * 16) * 10 + (wRand() - 0.5) * 14;
    const bVal = Math.max(70, Math.min(185, Math.round(128 + wave)));
    const rVal = Math.max(162, Math.min(224, Math.round(192 - wave * 0.9)));
    wbCtx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.55)`;
    wbCtx.fillRect(0, y, woodSize, 1);
    wrCtx.fillStyle = `rgba(${rVal},${rVal},${rVal},0.52)`;
    wrCtx.fillRect(0, y, woodSize, 1);
  }
  for (let i = 0; i < 420; i++) {
    const x = wRand() * woodSize;
    const y = wRand() * woodSize;
    const w = 18 + wRand() * 68;
    const dark = wRand() > 0.45 ? 92 : 160;
    wbCtx.fillStyle = `rgba(${dark},${dark},${dark},0.28)`;
    wbCtx.fillRect(x, y, w, 1);
    const rv = 175 + Math.floor(wRand() * 44);
    wrCtx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    wrCtx.fillRect(x, y, w, 1.2);
  }

  const woodGrainBump = configureTileable(new THREE.CanvasTexture(wbCanvas), 3, 3, maxAniso);
  const woodGrainRoughness = configureTileable(new THREE.CanvasTexture(wrCanvas), 3, 3, maxAniso);

  // 3. Sand-cast V-Pro champagne-bronze harp plate speckle
  const plateSize = 256;
  const pbCanvas = document.createElement('canvas');
  pbCanvas.width = plateSize;
  pbCanvas.height = plateSize;
  const pbCtx = pbCanvas.getContext('2d')!;
  const prCanvas = document.createElement('canvas');
  prCanvas.width = plateSize;
  prCanvas.height = plateSize;
  const prCtx = prCanvas.getContext('2d')!;

  const pImg = pbCtx.createImageData(plateSize, plateSize);
  const prImg = prCtx.createImageData(plateSize, plateSize);
  const pRand = mulberry32(1933);
  for (let i = 0; i < plateSize * plateSize; i++) {
    const n = (pRand() + pRand() - 1) * 44;
    const b = Math.max(40, Math.min(220, Math.round(128 + n)));
    const r = Math.max(92, Math.min(148, Math.round(118 + n * 0.48))); // 0.36 - 0.58 sand-cast metal
    const idx = i * 4;
    pImg.data[idx] = b;
    pImg.data[idx + 1] = b;
    pImg.data[idx + 2] = b;
    pImg.data[idx + 3] = 255;
    prImg.data[idx] = r;
    prImg.data[idx + 1] = r;
    prImg.data[idx + 2] = r;
    prImg.data[idx + 3] = 255;
  }
  pbCtx.putImageData(pImg, 0, 0);
  prCtx.putImageData(prImg, 0, 0);

  const castPlateBump = configureTileable(new THREE.CanvasTexture(pbCanvas), 4, 4, maxAniso);
  const castPlateRoughness = configureTileable(new THREE.CanvasTexture(prCanvas), 4, 4, maxAniso);

  // 4. Subtle hand-rubbed polyester lacquer micro-roughness (prevents sterile CGI mirror blob)
  const lacSize = 256;
  const lacCanvas = document.createElement('canvas');
  lacCanvas.width = lacSize;
  lacCanvas.height = lacSize;
  const lacCtx = lacCanvas.getContext('2d')!;
  const lacImg = lacCtx.createImageData(lacSize, lacSize);
  const lacRand = mulberry32(6041);
  for (let y = 0; y < lacSize; y++) {
    for (let x = 0; x < lacSize; x++) {
      // Soft multi-frequency wave + whisper of buffing micro-variation (roughness 0.14 - 0.24)
      const wave =
        Math.sin((x / lacSize) * Math.PI * 4) * Math.cos((y / lacSize) * Math.PI * 4) * 6 +
        Math.sin(((x + y) / lacSize) * Math.PI * 8) * 3.5;
      const noise = (lacRand() - 0.5) * 8;
      const v = Math.max(34, Math.min(64, Math.round(48 + wave + noise)));
      const idx = (y * lacSize + x) * 4;
      lacImg.data[idx] = v;
      lacImg.data[idx + 1] = v;
      lacImg.data[idx + 2] = v;
      lacImg.data[idx + 3] = 255;
    }
  }
  lacCtx.putImageData(lacImg, 0, 0);
  const lacquerRoughness = configureTileable(new THREE.CanvasTexture(lacCanvas), 2, 2, maxAniso);

  // 5. Fine matte-satin Ivorite white key tactile variation (roughness 0.31 - 0.43)
  const ivSize = 128;
  const ivCanvas = document.createElement('canvas');
  ivCanvas.width = ivSize;
  ivCanvas.height = ivSize;
  const ivCtx = ivCanvas.getContext('2d')!;
  const ivImg = ivCtx.createImageData(ivSize, ivSize);
  const ivRand = mulberry32(3391);
  for (let y = 0; y < ivSize; y++) {
    const streak = Math.sin((y / ivSize) * Math.PI * 10) * 6;
    for (let x = 0; x < ivSize; x++) {
      const v = Math.max(78, Math.min(114, Math.round(95 + streak + (ivRand() - 0.5) * 14)));
      const idx = (y * ivSize + x) * 4;
      ivImg.data[idx] = v;
      ivImg.data[idx + 1] = v;
      ivImg.data[idx + 2] = v;
      ivImg.data[idx + 3] = 255;
    }
  }
  ivCtx.putImageData(ivImg, 0, 0);
  const ivoriteRoughness = configureTileable(new THREE.CanvasTexture(ivCanvas), 2, 2, maxAniso);

  return {
    leatherBump,
    leatherRoughness,
    woodGrainBump,
    woodGrainRoughness,
    castPlateBump,
    castPlateRoughness,
    lacquerRoughness,
    ivoriteRoughness,
    dispose: () => {
      leatherBump.dispose();
      leatherRoughness.dispose();
      woodGrainBump.dispose();
      woodGrainRoughness.dispose();
      castPlateBump.dispose();
      castPlateRoughness.dispose();
      lacquerRoughness.dispose();
      ivoriteRoughness.dispose();
    },
  };
}

/**
 * Generates a softly feathered studio softbox gradient texture so PMREM reflections
 * graduate smoothly across curved black lacquer like commercial piano photography
 * instead of casting harsh sharp-edged CGI box stripes.
 */
export function createSoftboxTexture(
  colorRgb: [number, number, number],
  softness = 0.72
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * (1 - softness) * 0.18,
    size / 2,
    size / 2,
    size / 2
  );
  const r = Math.min(255, Math.round(colorRgb[0] * 255));
  const g = Math.min(255, Math.round(colorRgb[1] * 255));
  const b = Math.min(255, Math.round(colorRgb[2] * 255));
  grad.addColorStop(0.0, `rgba(${r},${g},${b},1.0)`);
  grad.addColorStop(0.35, `rgba(${r},${g},${b},0.65)`);
  grad.addColorStop(0.7, `rgba(${r},${g},${b},0.16)`);
  grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
