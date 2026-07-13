/**
 * Khilona Junction Express — hero train config (cinematic timeline).
 */

import { HERO_TIMELINE } from '@/components/hero/motion/HeroTimeline';
import { HERO_BACKGROUND_DESKTOP } from '@/components/hero/HeroLayers/hero-background.constants';

/** Desktop BG aspect — used to match object-cover rail alignment across screens */
export const HERO_DESKTOP_BG_ASPECT =
  HERO_BACKGROUND_DESKTOP.width / HERO_BACKGROUND_DESKTOP.height;

export const HERO_TRAIN = {
  closed: {
    webp: '/Train/train-default.webp',
    png: '/Train/train-default.png',
  },
  open: {
    webp: '/Train/train-open-door.webp',
    png: '/Train/train-open-door.png',
  },
  /** Shared intrinsic size — closed + open matched for zero swap shift */
  width: 1435,
  height: 254,
  /**
   * Full train — rear flush to the right edge when parked.
   */
  desktopWidth: '78%',
  tabletWidth: '90%',
  mobileWidth: '98%',
  /**
   * Mobile / tablet: percentage bottoms (portrait BG).
   */
  tabletBottom: '18%',
  mobileBottom: '15%',
  mobileExtraDropPx: 8,
  tabletExtraDropPx: 25,
  /**
   * Desktop: fraction of the BACKGROUND IMAGE height from its bottom edge
   * to the first railway track (under the platform). Used with object-cover
   * math so every desktop size lands on the same rail.
   */
  desktopFirstRailFromBottom: 0.137,
  /** Tiny optical lift so wheels sit on the rail (not through it) */
  desktopWheelNudge: 0.010,
  /** Scroll px before departure begins (avoids touch/jitter overshoot) */
  departureStartPx: 48,
  /** Scroll span for a full departure — long so small scrolls don't rocket the train */
  departureDistancePx: 1100,
  /** Exit travel — just enough to clear the viewport, not a hard snap */
  departureExitPercent: '-102%',
  enterDelayMs: HERO_TIMELINE.trainEnter,
  enterDurationMs: HERO_TIMELINE.trainDuration,
  enterEasing: HERO_TIMELINE.trainEasing,
  brakeDustDelayMs: HERO_TIMELINE.dust,
  brakeDustDurationMs: HERO_TIMELINE.dustDuration,
  brakeDustMaxOpacity: 0.16,
  doorOpenAtMs: HERO_TIMELINE.doorOpen,
} as const;

export const HERO_TRAIN_PATHS = {
  default: HERO_TRAIN.closed,
  openDoor: HERO_TRAIN.open,
} as const;

export const HERO_TRAIN_DOOR_RATIO = 0.265;
export const HERO_TRAIN_WIDTH = HERO_TRAIN.width;
export const HERO_TRAIN_HEIGHT = HERO_TRAIN.height;
