/**
 * Khilona Junction Express — hero train config.
 * Right-flush park (no gap after rear) + mount-gated enter + brake dust.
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
   * Mobile: large presence for visitors. Desktop: shorter.
   * Rear flush to the right edge (no trailing gap).
   */
  desktopWidth: '52%',
  tabletWidth: '72%',
  mobileWidth: '96%',
  /** Wheel-to-rail alignment (nearest track — never on platform) */
  desktopBottom: '13.5%',
  tabletBottom: '13%',
  mobileBottom: '13%',
  /**
   * Enter from off-screen right → decelerate → park flush right.
   * Animation is applied after client mount so desktop never skips enter.
   */
  enterDelayMs: 1000,
  enterDurationMs: 2800,
  enterEasing: 'cubic-bezier(0.08, 0.78, 0.12, 1)',
  /** Milestone 4 — brake dust under wheels (max under 0.2) */
  brakeDustMaxOpacity: 0.18,
  brakeDustDurationMs: 3400,
} as const;

/** @deprecated Prefer HERO_TRAIN — kept for any residual imports */
export const HERO_TRAIN_PATHS = {
  default: HERO_TRAIN.closed,
  openDoor: HERO_TRAIN.open,
} as const;

export const HERO_TRAIN_DOOR_RATIO = 0.265;

export const HERO_TRAIN_WIDTH = HERO_TRAIN.width;
export const HERO_TRAIN_HEIGHT = HERO_TRAIN.height;
