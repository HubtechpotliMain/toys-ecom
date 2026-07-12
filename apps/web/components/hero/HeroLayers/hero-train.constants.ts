/**
 * Khilona Junction Express — hero train config.
 * Placement tokens + Milestone 1–3 enter (translateX only, cubic-bezier brake).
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
   * Full-length on screen (no intentional rear crop).
   * Sized so nose + rear sit inside the viewport with clear margins.
   * Centered via left: 50% + translateX(-50%).
   */
  desktopWidth: '68%',
  tabletWidth: '78%',
  mobileWidth: '88%',
  /** Wheel-to-rail alignment (nearest track — never on platform) */
  desktopBottom: '13.5%',
  tabletBottom: '13%',
  mobileBottom: '13%',
  /**
   * Milestone 1–3 — enter from off-screen right.
   * Start fast → decelerate → stop (cubic-bezier ease-out brake).
   */
  offscreenTranslateX: '120vw',
  enterDelayMs: 1000,
  enterDurationMs: 2800,
  /** Fast start, natural slowdown, soft settle on the rails */
  enterEasing: 'cubic-bezier(0.08, 0.78, 0.12, 1)',
} as const;

/** @deprecated Prefer HERO_TRAIN — kept for any residual imports */
export const HERO_TRAIN_PATHS = {
  default: HERO_TRAIN.closed,
  openDoor: HERO_TRAIN.open,
} as const;

export const HERO_TRAIN_DOOR_RATIO = 0.265;

export const HERO_TRAIN_WIDTH = HERO_TRAIN.width;
export const HERO_TRAIN_HEIGHT = HERO_TRAIN.height;
