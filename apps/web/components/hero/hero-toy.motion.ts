import type { HeroToyAnimationType } from '@/components/hero/hero-toys';

/** Centralized motion tokens for the Hero toy showcase — no inline magic numbers. */

export const HERO_TOY_MOTION = {
  enterDuration: 0.55,
  enterStagger: 0.09,
  hoverDuration: 0.28,
  idleMinMs: 12_000,
  idleMaxMs: 15_000,
  idleDuration: 1.1,
  easeOut: 'easeOut' as const,
} as const;

export type HeroToyEnterVariant = {
  initial: Record<string, number>;
  animate: Record<string, number>;
};

export const HERO_TOY_ENTER: Record<HeroToyAnimationType, HeroToyEnterVariant> = {
  train: {
    initial: { opacity: 0, scale: 0.86, y: 10 },
    animate: { opacity: 1, scale: 1, y: 0 },
  },
  car: {
    initial: { opacity: 0, x: -36, rotate: -6 },
    animate: { opacity: 1, x: 0, rotate: 0 },
  },
  teddy: {
    initial: { opacity: 0, y: 28 },
    animate: { opacity: 1, y: 0 },
  },
  robot: {
    initial: { opacity: 0, y: 12, scale: 0.94 },
    animate: { opacity: 1, y: 0, scale: 1 },
  },
  blocks: {
    initial: { opacity: 0, y: 32 },
    animate: { opacity: 1, y: 0 },
  },
  football: {
    initial: { opacity: 0, x: -16, rotate: -40 },
    animate: { opacity: 1, x: 0, rotate: 0 },
  },
  airplane: {
    initial: { opacity: 0, x: 40, y: -18, rotate: -8 },
    animate: { opacity: 1, x: 0, y: 0, rotate: 0 },
  },
  dinosaur: {
    initial: { opacity: 0, y: 24 },
    animate: { opacity: 1, y: 0 },
  },
};

export type HeroToyHoverVariant = {
  rest: Record<string, number>;
  hover: Record<string, number>;
};

export const HERO_TOY_HOVER: Record<HeroToyAnimationType, HeroToyHoverVariant> = {
  train: {
    rest: { scale: 1, y: 0 },
    hover: { scale: 1.03, y: -2 },
  },
  car: {
    rest: { x: 0, rotate: 0 },
    hover: { x: 8, rotate: 2 },
  },
  teddy: {
    rest: { scale: 1, rotate: 0 },
    hover: { scale: 1.05, rotate: -3 },
  },
  robot: {
    rest: { rotate: 0, y: 0 },
    hover: { rotate: 4, y: -3 },
  },
  blocks: {
    rest: { y: 0 },
    hover: { y: -6 },
  },
  football: {
    rest: { rotate: 0 },
    hover: { rotate: 14 },
  },
  airplane: {
    rest: { rotate: 0, y: 0 },
    hover: { rotate: -8, y: -4 },
  },
  dinosaur: {
    rest: { rotate: 0, x: 0 },
    hover: { rotate: -4, x: 2 },
  },
};

/** One-shot idle personality pulses (only one toy at a time). */
export const HERO_TOY_IDLE: Record<
  HeroToyAnimationType,
  { keyframes: Record<string, string | number | Array<string | number>>; duration: number }
> = {
  train: {
    keyframes: { filter: ['brightness(1)', 'brightness(1.12)', 'brightness(1)'] },
    duration: 1.2,
  },
  car: {
    keyframes: { x: [0, 6, 0], rotate: [0, 3, 0] },
    duration: 1.0,
  },
  teddy: {
    keyframes: { scale: [1, 1.04, 1] },
    duration: 1.4,
  },
  robot: {
    keyframes: { filter: ['brightness(1)', 'brightness(1.18)', 'brightness(1)'], y: [0, -2, 0] },
    duration: 1.1,
  },
  blocks: {
    keyframes: { y: [0, -5, 0] },
    duration: 0.9,
  },
  football: {
    keyframes: { rotate: [0, 18, 0] },
    duration: 1.0,
  },
  airplane: {
    keyframes: { y: [0, -5, 0], rotate: [0, -3, 0] },
    duration: 1.3,
  },
  dinosaur: {
    keyframes: { rotate: [0, -5, 2, 0] },
    duration: 1.2,
  },
};
