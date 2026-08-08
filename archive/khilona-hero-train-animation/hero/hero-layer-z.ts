/**
 * Semantic stacking order for hero visual layers (low → high).
 *
 * Background → Details → Haze → Dust → Train → TrainEffects → Clock → Content
 * Train sits above haze / below typography (Milestone 4.2 static placement).
 * trainEffects (Milestone 7) sits above train body, below clock and content.
 */
export const HERO_LAYER_Z_INDEX = {
  background: 1,
  ambientBirds: 1,
  morningLight: 2,
  stationDetails: 3,
  ambientParticles: 4,
  atmosphericHaze: 4,
  clock: 5,
  train: 6,
  /** Milestone 7 — particle canvas (brake dust, mist, steam, wheel dust) */
  trainEffects: 7,
  /** World of Toys — platform arrivals (above train, below typography) */
  toyShowcase: 8,
  content: 10,
} as const;
