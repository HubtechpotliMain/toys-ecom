/** Centralized motion tokens for Journey platform cards (Milestone 5.4) */

export const JOURNEY_CARD_MOTION = {
  /** Hover / focus transition */
  durationMs: 280,
  /** Pressed / active feedback */
  pressDurationMs: 100,
  /** Translate Y on hover (px) — mid of 6–8 */
  liftY: -7,
  /** Hover scale */
  scale: 1.02,
  /** Active press scale */
  pressScale: 0.99,
  /** CTA arrow slide on hover (px) */
  arrowSlideX: 6,
} as const;
