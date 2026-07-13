/**
 * Khilona Junction hero choreography — absolute clock from mount (ms).
 * All values are "elapsed ms since component mount".
 *
 * Timer arithmetic in HeroTrainLayer.tsx:
 *   start() fires ~2 rAF frames after mount (≈ 33 ms ≈ 0 for our purposes).
 *   setTimeout durations are therefore equal to these absolute values.
 */
export const HERO_TIMELINE = {
  /** 0.0s — station, nav, hero text all visible immediately */
  heroLoad: 0,
  /** 0.2s — clouds already drifting (CSS animation-delay in background CSS) */
  clouds: 200,
  /** 0.3s — sun glow breathing starts (CSS animation-delay in haze CSS) */
  sunGlow: 300,
  /** 0.5s — train begins entering from off-screen right */
  trainEnter: 500,
  /**
   * Train travel duration: 3.0 s → stop lands at 3.5 s (0.5 + 3.0).
   * Premium cubic-bezier — gentle ramp-up, comfortable cruise, long
   * elegant deceleration. Feels like a Shinkansen entering a station.
   * Not dramatically fast; smooth and premium.
   */
  trainDuration: 3000,
  /** 3.5s — train fully stopped */
  trainStop: 3500,
  /** 3.55s — brake dust puff behind rear wheels */
  dust: 3550,
  dustDuration: 700,
  /**
   * 3.9s — open-door swap (400 ms intentional pause after stop).
   * The pause makes it feel like passengers are about to board —
   * the door opening feels intentional rather than mechanical.
   */
  doorOpen: 3900,
  /**
   * 4.4s — World of Toys showcase begins.
   * Sequence: doors open → warm cabin light → 500 ms breath → toys emerge.
   */
  toyShowcase: 4400,
  /** 4.4s — CTA reveal */
  ctaReveal: 4400,
  ctaDuration: 500,
  /** 4.9s — scroll indicator float */
  scrollIndicator: 4900,
  /**
   * Premium train easing — models real rail inertia:
   *   P1 (0.05, 0.72): very gentle initial push (heavy train overcoming inertia)
   *   P2 (0.18, 1.00): lands exactly at 1 — zero overshoot, dead stop
   * Result: slow warm-up → comfortable cruise → long, smooth braking.
   */
  trainEasing: 'cubic-bezier(0.05, 0.72, 0.18, 1)',
} as const;

export type HeroTimelineKey = keyof typeof HERO_TIMELINE;
