/**
 * Khilona Junction Express — hero train config (cinematic timeline).
 */

import { HERO_TIMELINE } from '@/components/hero/motion/HeroTimeline';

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
   * Full train, rear flush to the right (zero trailing gap).
   */
  desktopWidth: '72%',
  tabletWidth: '85%',
  mobileWidth: '96%',
  /**
   * Wheel-to-rail alignment.
   * Mobile: first railway track just below the platform edge.
   */
  desktopBottom: '28%',
  tabletBottom: '18%',
  mobileBottom: '15%',
  /** Desktop drop onto rails (lower = higher on screen) */
  desktopRailOffsetPx: 135,
  /** Mobile: light drop so wheels sit on the first track under the platform */
  mobileExtraDropPx: 8,
  tabletExtraDropPx: 25,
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
