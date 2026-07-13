/**
 * Khilona Junction — Ambient Birds Configuration.
 */

export const AMBIENT_BIRDS_CONFIG = {
  /** How often a new flock spawns (ms) */
  spawnIntervalMin: 15000,
  spawnIntervalMax: 20000,

  /** How many birds in a flock */
  birdsPerFlockMin: 2,
  birdsPerFlockMax: 3,

  /** How long it takes a bird to cross the screen (ms) */
  flightDurationMin: 20000,
  flightDurationMax: 30000,

  /** Restrict spawning to the upper sky (fraction of viewport height) */
  skyZoneTop: 0.05,
  skyZoneBottom: 0.30,

  /** 
   * Maximum vertical drift during flight (fraction of viewport height).
   * Birds will wander up or down slightly as they fly.
   */
  verticalWanderMax: 0.1,
} as const;
