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
  width: 1435,
  height: 254,
  /** Responsive widths per cinematic brief */
  desktopWidth: '55%',
  tabletWidth: '72%',
  mobileWidth: '95%',
  /** Wheel-to-rail; slightly lifted for visibility */
  desktopBottom: '16.5%',
  tabletBottom: '16%',
  mobileBottom: '16%',
  enterDelayMs: HERO_TIMELINE.trainEnter,
  enterDurationMs: HERO_TIMELINE.trainDuration,
  enterEasing: HERO_TIMELINE.trainEasing,
  /** Dust starts at 4.6s absolute; duration ~700ms */
  brakeDustDelayMs: HERO_TIMELINE.dust,
  brakeDustDurationMs: HERO_TIMELINE.dustDuration,
  brakeDustMaxOpacity: 0.16,
  /** Door opens at 5.0s absolute */
  doorOpenAtMs: HERO_TIMELINE.doorOpen,
} as const;

export const HERO_TRAIN_PATHS = {
  default: HERO_TRAIN.closed,
  openDoor: HERO_TRAIN.open,
} as const;

export const HERO_TRAIN_DOOR_RATIO = 0.265;
export const HERO_TRAIN_WIDTH = HERO_TRAIN.width;
export const HERO_TRAIN_HEIGHT = HERO_TRAIN.height;
