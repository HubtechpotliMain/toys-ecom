/** Official Khilona Junction Express — hero train layer assets (Milestone 4.2) */

export const HERO_TRAIN_PATHS = {
  default: {
    /** Primary delivery format */
    webp: '/Train/train-default.webp',
    /** Fallback for browsers without WebP */
    png: '/Train/train-default.png',
  },
  /** Reserved for Milestone 4.3+ door animation — not used in static integration */
  openDoor: {
    webp: '/Train/train-open-door.webp',
    png: '/Train/train-open-door.png',
  },
} as const;

/** First passenger door center ≈ 26.5% from the locomotive nose (source art) */
export const HERO_TRAIN_DOOR_RATIO = 0.265;

/**
 * Trimmed source art dimensions (transparent padding removed) —
 * prevents layout shift and keeps wheels on the rail line.
 */
export const HERO_TRAIN_WIDTH = 1435;
export const HERO_TRAIN_HEIGHT = 254;
