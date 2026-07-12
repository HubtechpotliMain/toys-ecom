/**
 * Khilona Junction Express — hero train config.
 * Right-flush park + enter + brake dust + open-door swap (M5).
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
   * Mobile: large presence. Desktop: clearer presence at 58%.
   * Rear flush to the right edge (no trailing gap).
   */
  desktopWidth: '58%',
  tabletWidth: '72%',
  mobileWidth: '96%',
  /** Lifted slightly above the rail for clearer visitor visibility */
  desktopBottom: '16.5%',
  tabletBottom: '16%',
  mobileBottom: '16%',
  /**
   * Enter from off-screen right → decelerate → park flush right.
   * Animation is applied after client mount; failsafe forces parked.
   */
  enterDelayMs: 1000,
  enterDurationMs: 2800,
  enterEasing: 'cubic-bezier(0.08, 0.78, 0.12, 1)',
  /**
   * Milestone 4 — brake dust under wheels.
   * Peak under 0.2; readable on ballast; fades after stop.
   */
  brakeDustMaxOpacity: 0.195,
  brakeDustDurationMs: 3600,
  /** Milestone 5 — wait after full stop, then instant door swap */
  doorOpenDelayMs: 400,
} as const;

/** @deprecated Prefer HERO_TRAIN — kept for any residual imports */
export const HERO_TRAIN_PATHS = {
  default: HERO_TRAIN.closed,
  openDoor: HERO_TRAIN.open,
} as const;

export const HERO_TRAIN_DOOR_RATIO = 0.265;

export const HERO_TRAIN_WIDTH = HERO_TRAIN.width;
export const HERO_TRAIN_HEIGHT = HERO_TRAIN.height;
