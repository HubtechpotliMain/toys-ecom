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
   * Parked composition — rear flush to right edge.
   * Keep width moderate so the consist stops on the right of the station
   * and does not surge deep across the viewport ("aage" overshoot).
   */
  desktopWidth: '58%',
  tabletWidth: '68%',
  /** Slightly wider on mobile for clearer presence */
  mobileWidth: '90%',
  /**
   * Mobile / tablet: percentage bottoms (portrait BG).
   * Mobile is LIFTED so the consist sits on the rail, not sunk at the bottom.
   */
  tabletBottom: '18%',
  mobileBottom: '24%',
  mobileExtraDropPx: 0,
  tabletExtraDropPx: 25,
  /**
   * Desktop: fraction of the BACKGROUND IMAGE height from its bottom edge
   * to the first railway track (under the platform). Used with object-cover
   * math so every desktop size lands on the same rail.
   */
  desktopFirstRailFromBottom: 0.137,
  /** Tiny optical lift so wheels sit on the rail (not through it) */
  desktopWheelNudge: 0.010,
  /** Ignore tiny touch scrolls — only leave after a clear intent */
  departureStartPx: 160,
  /** Long scroll span for a calm departure */
  departureDistancePx: 1400,
  /** Exit just past the left edge */
  departureExitPercent: '-105%',
  /** Disable scroll-triggered departure until product wants it (park sticky) */
  departureEnabled: false,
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
