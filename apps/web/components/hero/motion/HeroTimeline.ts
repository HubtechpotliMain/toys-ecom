/**
 * Khilona Junction hero choreography — absolute clock from mount (ms).
 * Matches the cinematic animation timeline.
 */
export const HERO_TIMELINE = {
  /** 0.0s — station / nav / hero text visible; train off-screen; CTA hidden */
  heroLoad: 0,
  /** 0.5s — subtle infinite cloud drift */
  clouds: 500,
  /** 1.2s — soft sunlight breathing glow */
  sunGlow: 1200,
  /** 2.0s — train begins enter */
  trainEnter: 2000,
  /**
   * Train travel duration so stop lands at 4.5s (2.0 + 2.5).
   * Slow cubic-bezier brake — not a UI slide.
   */
  trainDuration: 2500,
  /** 4.5s — train fully stopped */
  trainStop: 4500,
  /** 4.6s — brake dust behind rear wheels */
  dust: 4600,
  dustDuration: 700,
  /** 5.0s — instant open-door swap */
  doorOpen: 5000,
  /** 5.5s — CTA reveal */
  ctaReveal: 5500,
  ctaDuration: 500,
  /** 6.0s — scroll indicator float */
  scrollIndicator: 6000,
  /** Train enter easing — realistic braking */
  trainEasing: 'cubic-bezier(0.18, 0.82, 0.22, 1)',
} as const;

export type HeroTimelineKey = keyof typeof HERO_TIMELINE;
