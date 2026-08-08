/**
 * Khilona Junction — Station Clock Configuration.
 *
 * Configurable coordinates for the clock face embedded in the background image.
 * If the clock isn't perfectly aligned with the background artwork, adjust
 * these percentages. They are relative to the image's intrinsic dimensions.
 */

export const HERO_CLOCK_CONFIG = {
  desktop: {
    // X, Y coordinates as a fraction (0.0 to 1.0) from the top-left of the image
    centerX: 0.5,
    centerY: 0.35,
    // Size as a fraction of the image width
    size: 0.08,
  },
  mobile: {
    centerX: 0.5,
    centerY: 0.25,
    size: 0.15,
  },
  animation: {
    /** 100-150ms per prompt */
    tickDurationMs: 120,
    /** 850-900ms per prompt */
    restDurationMs: 880,
  },
} as const;
