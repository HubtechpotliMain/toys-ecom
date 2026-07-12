/**
 * Khilona Junction Express — hero train config (Milestone 4.2).
 * Placement tokens drive CSS custom properties; door swap is static until 4.3+.
 */

export const HERO_TRAIN = {
  closed: {
    webp: '/Train/train-default.webp',
    png: '/Train/train-default.png',
  },
  open: {
    webp: '/Train/train-open-door.webp',
    png: '/Train/train-open-door.png',
  },
  /** Intrinsic size of trimmed art (transparent padding removed) */
  width: 1435,
  height: 254,
  /** Cinematic width — rear coaches intentionally crop off-screen */
  desktopWidth: '48%',
  tabletWidth: '64%',
  mobileWidth: '80%',
  /**
   * Wheel-to-rail alignment (nearest visible track in first viewport).
   * Tuned so the train clears sticky chrome and sits on rails under 100svh.
   */
  desktopBottom: '14%',
  tabletBottom: '14%',
  mobileBottom: '10%',
  /** Slightly negative right — rear coaches crop; nose stays in frame */
  desktopRight: '-4%',
  tabletRight: '-8%',
  /** Mobile left anchor; translateX(-50%) keeps the nose in frame while rear exits right */
  mobileLeft: '62%',
  tabletLeft: '55%',
} as const;

/** @deprecated Prefer HERO_TRAIN — kept for any residual imports */
export const HERO_TRAIN_PATHS = {
  default: HERO_TRAIN.closed,
  openDoor: HERO_TRAIN.open,
} as const;

export const HERO_TRAIN_DOOR_RATIO = 0.265;

export const HERO_TRAIN_WIDTH = HERO_TRAIN.width;
export const HERO_TRAIN_HEIGHT = HERO_TRAIN.height;
