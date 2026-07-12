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
   * Mobile 130%: larger than pre-double 95%, small enough that wheels stay in-viewport.
   */
  desktopWidth: '55%',
  tabletWidth: '74%',
  mobileWidth: '130%',
  /**
   * Wheel-to-rail alignment (nearest track only — never on platform).
   * Mobile bottom lifted so the full silhouette clears the viewport fold.
   */
  desktopBottom: '13.5%',
  tabletBottom: '13%',
  mobileBottom: '13%',
  /** Stronger negative right — more rear coaches past the viewport */
  desktopRight: '-8%',
  tabletRight: '-12%',
  /**
   * Mobile left anchor with translateX(-50%):
   * nose stays in frame; rear coaches exit right.
   */
  mobileLeft: '85%',
  tabletLeft: '55%',
  /**
   * Milestone 1–2 — enter from fully off-screen right (translateX only).
   * Delay 1s, then ease-out over 2.8s to the parked layout.
   */
  offscreenTranslateX: '110vw',
  enterDelayMs: 1000,
  enterDurationMs: 2800,
  enterEasing: 'ease-out',
} as const;

/** @deprecated Prefer HERO_TRAIN — kept for any residual imports */
export const HERO_TRAIN_PATHS = {
  default: HERO_TRAIN.closed,
  openDoor: HERO_TRAIN.open,
} as const;

export const HERO_TRAIN_DOOR_RATIO = 0.265;

export const HERO_TRAIN_WIDTH = HERO_TRAIN.width;
export const HERO_TRAIN_HEIGHT = HERO_TRAIN.height;
