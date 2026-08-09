/**
 * Khilona Junction hero choreography — absolute clock from mount (ms).
 *
 * Beat:
 *   0s      — before plate visible, train off-screen right
 *   0.2–4.2s — train enters (heavy cinematic ease)
 *   4.2s    — train stops
 *   4.2–5.0s — before→after background crossfade (800ms) under the train
 */

export const HERO_TIMELINE = {
  /** 0.0s — station plate visible immediately */
  heroLoad: 0,
  /** 0.2s — clouds already drifting */
  clouds: 200,
  /** 0.3s — sun glow breathing */
  sunGlow: 300,
  /** 0.2s — train begins entering from off-screen right */
  trainEnter: 200,
  /**
   * Travel duration: 4.0 s → stop lands at 4.2 s (0.2 + 4.0).
   */
  trainDuration: 4000,
  /** 4.2s — train fully stopped */
  trainStop: 4200,
  /** 4.3s — brake dust puff */
  dust: 4300,
  dustDuration: 700,
  /**
   * 4.2s — begin before→after plate crossfade (hidden by parked train).
   */
  bgCrossfadeStart: 4200,
  /** Crossfade length — ease-in-out opacity only */
  bgCrossfadeDuration: 800,
  /**
   * 4.6s — open-door swap (short pause after stop).
   */
  doorOpen: 4600,
  /**
   * 5.0s — after plate fully visible (toys “arrived” with the train).
   */
  toyShowcase: 5000,
  /** 5.0s — CTA / scroll cues */
  ctaReveal: 5000,
  ctaDuration: 500,
  /** 5.5s — scroll indicator */
  scrollIndicator: 5500,
  /**
   * Heavy cinematic ease — gentle leave, long cruise, soft settle.
   * cubic-bezier(0.22, 1, 0.36, 1)
   */
  trainEasing: 'cubic-bezier(0.22, 1, 0.36, 1)',
} as const;

export type HeroTimelineKey = keyof typeof HERO_TIMELINE;
