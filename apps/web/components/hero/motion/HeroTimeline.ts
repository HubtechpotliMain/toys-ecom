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
  /** 2.0s — train begins enter from off-screen right */
  trainEnter: 2000,
  /**
   * Train travel duration: 3.5 s → stop lands at 5.5 s (2.0 + 3.5).
   * Premium cubic-bezier — gentle ramp-up, comfortable cruise, long
   * elegant deceleration. Feels like a Shinkansen entering a station.
   */
  trainDuration: 3500,
  /** 5.5s — train fully stopped */
  trainStop: 5500,
  /** 5.6s — brake dust behind rear wheels */
  dust: 5600,
  dustDuration: 700,
  /** 6.1s — instant open-door swap (500 ms pause after stop) */
  doorOpen: 6100,
  /** 6.6s — CTA reveal */
  ctaReveal: 6600,
  ctaDuration: 500,
  /** 7.1s — scroll indicator float */
  scrollIndicator: 7100,
  /**
   * Premium train easing — models real rail inertia:
   *   P1 (0.05, 0.72): very gentle initial push (heavy train overcoming inertia)
   *   P2 (0.18, 1.00): lands exactly at 1 — zero overshoot, dead stop
   * Result: slow warm-up → comfortable cruise → long, smooth braking.
   */
  trainEasing: 'cubic-bezier(0.05, 0.72, 0.18, 1)',
} as const;

export type HeroTimelineKey = keyof typeof HERO_TIMELINE;
