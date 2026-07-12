/**
 * Semantic stacking order for hero visual layers (low → high).
 *
 * Background → Details → Haze → Dust → Train → Clock → Content
 * Train sits above haze / below typography (Milestone 4.2 static placement).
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
