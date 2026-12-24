import { PIANO_AUDIO_BASE_URL } from '../audio/pianoSamples';
import {
  CAMERA_PRESETS,
  type CameraPreset,
  type CameraPresetId,
  PIANO_MODEL_URL,
} from '../scene/pianoConfig';

export type PianoThumbnailKey = 'steinway-model-d' | 'yamaha-cfx' | 'bosendorfer-imperial-290';

export interface PianoSpecification {
  label: string;
  value: string;
}

export interface PianoAudioConfig {
  /** Extensible profile identifier for future per-instrument sample banks / voicing. */
  profileId: string;
  /** Short human-readable label describing the active acoustic source. */
  label: string;
  /** Base path for sampled audio files. */
  baseUrl: string;
  /** Reserved send level for future convolution/hall ambience tailoring. */
  reverbSend: number;
}

export interface PianoLightingConfig {
  keyLightColor: string;
  rimLightColor: string;
  fillLightColor: string;
  spotLightColor: string;
  floorRingColor: string;
}

export interface PianoCatalogEntry {
  id: string;
  brand: string;
  model: string;
  fullName: string;
  category: string;
  lengthSummary: string;
  subtitle: string;
  shortDescription: string;
  description: string;
  origin: string;
  thumbnailKey: PianoThumbnailKey;
  thumbnailAlt: string;
  model3D: string;
  specifications: PianoSpecification[];
  cameraPresets: Record<CameraPresetId, CameraPreset>;
  audioConfig: PianoAudioConfig;
  lighting: PianoLightingConfig;
  keyCount?: 88 | 97;
}

export const YAMAHA_CFX_CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  hero: {
    id: 'hero',
    label: '經典視角',
    // Slightly wider 3/4 concert view tailored to the CFX's 275 x 160 x 103 cm footprint
    position: [4.38, 2.28, 3.82],
    target: [-0.06, 0.48, 0.14],
    fov: 34,
  },
  keyboard: {
    id: 'keyboard',
    label: '鍵盤與座椅',
    position: [1.58, 1.30, 2.90],
    target: [-0.02, 0.57, 1.15],
    fov: 34,
  },
  profile: {
    id: 'profile',
    label: '琴體曲線',
    position: [4.68, 1.36, 0.15],
    target: [-0.06, 0.62, 0.12],
    fov: 33,
  },
  harp: {
    id: 'harp',
    label: '俯視琴弦',
    position: [2.12, 3.30, 0.52],
    target: [-0.10, 0.74, -0.08],
    fov: 35,
  },
};

export const BOSENDORFER_290_CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  hero: {
    id: 'hero',
    label: '經典視角',
    // Slightly wider 3/4 view framing the imposing 290 x 168 x 102 cm Imperial & extra-bass flap
    position: [4.62, 2.34, 4.02],
    target: [-0.06, 0.50, 0.14],
    fov: 34,
  },
  keyboard: {
    id: 'keyboard',
    label: '97 鍵與座椅',
    // Angled slightly toward the bass side so all 9 extra sub-bass keys (C0–G#0) & hinged cover flap shine
    position: [-0.88, 1.18, 3.05],
    target: [-0.14, 0.72, 1.18],
    fov: 36,
  },
  profile: {
    id: 'profile',
    label: '琴體曲線',
    position: [4.88, 1.38, 0.14],
    target: [-0.06, 0.62, 0.12],
    fov: 33,
  },
  harp: {
    id: 'harp',
    label: '俯視琴弦',
    position: [2.18, 3.42, 0.54],
    target: [-0.10, 0.74, -0.10],
    fov: 35,
  },
};

export const PIANO_CATALOG: PianoCatalogEntry[] = [
  {
    id: 'steinway-model-d',
    brand: 'Steinway & Sons',
    model: 'Model D',
    fullName: 'Steinway & Sons Model D',
    category: 'Concert Grand Piano',
    lengthSummary: '274 cm',
    subtitle: 'Concert Grand · 274 cm · Ebony High Polish',
    shortDescription: '世界音樂廳的經典基準，擁有渾厚深邃的共鳴與細膩層次的表現力。',
    description:
      'Steinway & Sons Model D 為旗艦級九尺演奏平台鋼琴，以手工製作的雲杉共鳴板與金色鑄鐵琴框聞名，能呈現飽滿而富有歌唱性的泛音結構。',
    origin: 'Hamburg / New York',
    thumbnailKey: 'steinway-model-d',
    thumbnailAlt: 'Steinway & Sons Model D 黑色拋光演奏平台鋼琴實拍風格攝影',
    model3D: PIANO_MODEL_URL,
    specifications: [
      { label: '類型', value: 'Concert Grand Piano' },
      { label: '全長', value: '274 cm (8 ft 11¾ in)' },
      { label: '寬度', value: '156 cm' },
      { label: '高度（閉蓋）', value: '99 cm' },
      { label: '重量', value: '約 480 kg' },
      { label: '琴鍵', value: '88 鍵' },
      { label: '外觀塗裝', value: '黑色高光聚酯烤漆' },
      { label: '踏板', value: '三踏板（弱音 / 延音保持 / 延音）' },
    ],
    cameraPresets: CAMERA_PRESETS,
    audioConfig: {
      profileId: 'concert-grand-default',
      label: 'Salamander Grand (共用真實取樣)',
      baseUrl: PIANO_AUDIO_BASE_URL,
      reverbSend: 0.24,
    },
    lighting: {
      keyLightColor: '#ffefd4',
      rimLightColor: '#ebd09c',
      fillLightColor: '#8ba6ce',
      spotLightColor: '#ffebd0',
      floorRingColor: '#c8a96a',
    },
  },
  {
    id: 'yamaha-cfx',
    brand: 'Yamaha',
    model: 'CFX',
    fullName: 'Yamaha CFX',
    category: 'Concert Grand Piano',
    lengthSummary: '275 cm',
    subtitle: 'Concert Grand · 275 cm · Polished Ebony · Ivorite',
    shortDescription: '濱松旗艦九尺演奏琴，以穿透力十足的清澈音色與現代化聲學比例著稱。',
    description:
      'Yamaha CFX 凝聚品牌超過一世紀的製琴工藝，採防眩光霧面琴蓋內側、開孔矩形譜架、平坦側頰板與 Ivorite 琴鍵設計，展現純粹且具辨識度的日系旗艦風範。',
    origin: 'Hamamatsu, Japan',
    thumbnailKey: 'yamaha-cfx',
    thumbnailAlt: 'Yamaha CFX 黑色拋光演奏平台鋼琴實拍風格攝影',
    model3D: '/models/yamaha-cfx.glb',
    specifications: [
      { label: '類型', value: 'Concert Grand Piano' },
      { label: '全長', value: '275 cm (9 ft 0 in)' },
      { label: '寬度', value: '160 cm' },
      { label: '高度（閉蓋）', value: '103 cm' },
      { label: '重量', value: '約 485 kg' },
      { label: '琴鍵', value: '88 鍵（Ivorite 白鍵 / 黑檀木黑鍵）' },
      { label: '外觀塗裝', value: '黑色拋光外殼 · 霧面內蓋與支撐桿' },
      { label: '品牌特徵', value: '開孔式矩形譜架 · 古銅金 YAMAHA 標誌' },
    ],
    cameraPresets: YAMAHA_CFX_CAMERA_PRESETS,
    audioConfig: {
      profileId: 'concert-grand-cfx-ready',
      label: 'Salamander Grand (共用真實取樣 · 音色可擴充)',
      baseUrl: PIANO_AUDIO_BASE_URL,
      reverbSend: 0.2,
    },
    lighting: {
      keyLightColor: '#f4f6fa',
      rimLightColor: '#dcdce2',
      fillLightColor: '#a4b8d6',
      spotLightColor: '#f6f3ec',
      floorRingColor: '#bfa472',
    },
    keyCount: 88,
  },
  {
    id: 'bosendorfer-imperial-290',
    brand: 'Bösendorfer',
    model: 'Imperial 290',
    fullName: 'Bösendorfer Imperial 290',
    category: 'Concert Grand Piano',
    lengthSummary: '290 cm · 97 Keys',
    subtitle: 'Concert Grand · 290 cm · 97 Keys (C0–C8) · Ebony High Polish',
    shortDescription: '維也納傳奇九尺六吋旗艦琴，獨創 97 鍵完整八度音域與低音擴展設計，展現交響樂團般的深邃共鳴。',
    description:
      'Bösendorfer Imperial 290 源自奧地利維也納手工製琴傳統，採全奧地利雲杉共鳴箱體結構與金色砂模鑄鐵琴框，並在低音端延伸 9 顆黑面低音鍵（C0–G#0）與經典可掀式護蓋，重現如管風琴般的磅礴低頻。',
    origin: 'Vienna, Austria',
    thumbnailKey: 'bosendorfer-imperial-290',
    thumbnailAlt: 'Bösendorfer Imperial 290 黑色拋光 97 鍵演奏平台鋼琴實拍風格攝影',
    model3D: '/models/bosendorfer-imperial-290.glb',
    specifications: [
      { label: '類型', value: 'Concert Grand Piano' },
      { label: '全長', value: '290 cm (9 ft 6 in)' },
      { label: '寬度', value: '168 cm' },
      { label: '高度（閉蓋）', value: '102 cm' },
      { label: '重量', value: '約 552 kg' },
      { label: '琴鍵', value: '97 鍵（8 完整八度 · C0–C8，含 9 顆低音擴展鍵）' },
      { label: '外觀塗裝', value: '黑色高光烤漆 · 可掀式低音鍵蓋板' },
      { label: '品牌特徵', value: '奧地利雲杉共鳴箱 · 維也納雕花譜架 · 金色 Bösendorfer 標誌' },
    ],
    cameraPresets: BOSENDORFER_290_CAMERA_PRESETS,
    audioConfig: {
      profileId: 'concert-grand-bosendorfer-ready',
      label: 'Salamander Grand (共用真實取樣 · 音色可擴充)',
      baseUrl: PIANO_AUDIO_BASE_URL,
      reverbSend: 0.28,
    },
    lighting: {
      keyLightColor: '#ffedd0',
      rimLightColor: '#f0cf92',
      fillLightColor: '#8ea2c4',
      spotLightColor: '#ffebc4',
      floorRingColor: '#d4b06a',
    },
    keyCount: 97,
  },
];

export const DEFAULT_PIANO_ID = PIANO_CATALOG[0].id;

export function getPianoById(id: string | null | undefined): PianoCatalogEntry | null {
  if (!id) {
    return null;
  }
  return PIANO_CATALOG.find((entry) => entry.id === id) ?? null;
}

export function parsePianoIdFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw = params.get('piano');
  if (!raw) {
    return null;
  }
  return getPianoById(raw)?.id ?? null;
}

export function buildPianoSearchQuery(currentSearch: string, pianoId: string | null): string {
  const params = new URLSearchParams(currentSearch);
  if (pianoId && getPianoById(pianoId)) {
    params.set('piano', pianoId);
  } else {
    params.delete('piano');
  }
  const str = params.toString();
  return str ? `?${str}` : '';
}
