import steinwayModelDCard from '../assets/images/steinway_model_d_card_1798079514346.jpg';
import yamahaCfxCard from '../assets/images/yamaha_cfx_card_1798079513909.jpg';
import bosendorferImperial290Card from '../assets/images/bosendorfer_imperial_290_card_1798084029282.jpg';
import type { PianoThumbnailKey } from './pianos';

export const PIANO_THUMBNAILS: Record<PianoThumbnailKey, string> = {
  'steinway-model-d': steinwayModelDCard,
  'yamaha-cfx': yamahaCfxCard,
  'bosendorfer-imperial-290': bosendorferImperial290Card,
};
