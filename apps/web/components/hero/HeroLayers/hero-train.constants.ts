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
  /**
   * Cinematic width — rear coaches intentionally crop off-screen.
   * Mobile is ~2× prior height (190% width vs 95%) while keeping aspect ratio.
   */
  desktopWidth: '55%',
  tabletWidth: '74%',
  mobileWidth: '190%',
  /**
   * Wheel-to-rail alignment (nearest track only — never on platform).
   * Retuned after scale-up so the taller silhouette stays on rails.
   */
  desktopBottom: '13.5%',
  tabletBottom: '13%',
  mobileBottom: '8%',
  /** Stronger negative right — more rear coaches past the viewport */
  desktopRight: '-8%',
  tabletRight: '-12%',
  /**
   * Mobile left anchor with translateX(-50%):
   * center near right half so the nose stays in frame and most coaches exit right.
   */
  mobileLeft: '98%',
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
