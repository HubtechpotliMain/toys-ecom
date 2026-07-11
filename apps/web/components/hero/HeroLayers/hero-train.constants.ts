/** Official Khilona Junction Express — hero train layer assets (Task 4.2) */
export const HERO_TRAIN_PATHS = {
  /** Primary delivery format */
  webp: '/Train/Train.webp',
  /** Fallback for browsers without WebP */
  png: '/Train/Train.png',
} as const;

/** First passenger door center ≈ 26.5% from the locomotive nose (source art) */
export const HERO_TRAIN_DOOR_RATIO = 0.265;

/** Source art dimensions — prevents layout shift */
export const HERO_TRAIN_WIDTH = 1536;
export const HERO_TRAIN_HEIGHT = 1024;
