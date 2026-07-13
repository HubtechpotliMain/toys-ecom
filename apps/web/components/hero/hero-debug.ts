/** Set NEXT_PUBLIC_DEBUG_HERO_LAYERS=true to enable visual debug overlays */
export const DEBUG_HERO_LAYERS = process.env.NEXT_PUBLIC_DEBUG_HERO_LAYERS === 'true';

export const HERO_LAYER_NAMES = [
  'background',
  'ambientBirds',
  'morningLight',
  'stationDetails',
  'ambientParticles',
  'atmosphericHaze',
  'train',
  'trainEffects',
  'toyShowcase',
  'clock',
  'content',
] as const;

export type HeroLayerName = (typeof HERO_LAYER_NAMES)[number];

