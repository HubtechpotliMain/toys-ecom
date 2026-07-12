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
   * Wheel-to-rail alignment (not on platform).
   * Extra drop onto rails: desktop ~6cm visual (~200px), mobile ~2.5cm (~55px).
   */
  desktopBottom: '28%',
  tabletBottom: '18%',
  mobileBottom: '16%',
  /** Total desktop drop from the platform token onto the rails (~5–7cm) */
  desktopRailOffsetPx: 155,
  /** Mobile / tablet extra drop onto the rails (~2–3cm) */
  mobileExtraDropPx: 30,
  tabletExtraDropPx: 40,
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
