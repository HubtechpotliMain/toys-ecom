/**
 * Semantic stacking order for hero visual layers (low → high).
 *
 * Background → Details → Haze → Dust → Train (shadow + contact haze + body) → Clock → Content
 * Train sits on the platform beneath typography; haze is the ambient bed for future steam.
 */
export const HERO_LAYER_Z_INDEX = {
  background: 1,
  stationDetails: 2,
  ambientParticles: 3,
  atmosphericHaze: 4,
  clock: 5,
  train: 6,
  content: 10,
} as const;
