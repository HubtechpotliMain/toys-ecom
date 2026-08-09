/**
 * Khilona Junction — Ambient Birds Configuration.
 */

export const AMBIENT_BIRDS_CONFIG = {
  /** How often a new flock/group spawns (ms) */
  spawnIntervalMin: 8000,
  spawnIntervalMax: 15000,

  /** How many birds in a group/flock (some can fly alone if we set min to 1, but user requested 3-6 visible at same time, small groups) */
  birdsPerFlockMin: 2,
  birdsPerFlockMax: 5,

  /** How long it takes a bird to cross the screen (ms) */
  flightDurationMin: 18000,
  flightDurationMax: 26000,

  /** Restrict spawning to the upper sky (fraction of viewport height) to avoid logo/train/CTAs */
  skyZoneTop: 0.10,
  skyZoneBottom: 0.28,

  /** 
   * Maximum vertical drift during flight (fraction of viewport height).
   * Birds will wander up or down slightly as they fly.
   */
  verticalWanderMax: 0.08,
} as const;
