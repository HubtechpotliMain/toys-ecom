import type { ColorScale } from './colors';
import { primary, accent, success, warning, danger, info } from './colors';

/** Warm orange — energetic primary CTA (logo-aligned) */
export const joy: ColorScale = primary;

/** Navy trust blue — parent confidence, logo-aligned */
export const trust: ColorScale = accent;

/** Energetic highlights — promos, badges */
export const spark: ColorScale = warning;

/** Soft violet — featured, premium moments */
export const wonder: ColorScale = {
  50: '#F5F3FF',
  100: '#EDE9FE',
  200: '#DDD6FE',
  300: '#C4B5FD',
  400: '#A78BFA',
  500: '#8B5CF6',
  600: '#7C3AED',
  700: '#6D28D9',
  800: '#5B21B6',
  900: '#4C1D95',
};

/** Success, in-stock, safety */
export const forest: ColorScale = success;

/** Low stock, caution */
export const sunrise: ColorScale = warning;

/** Errors, out of stock */
export const ember: ColorScale = danger;

/** Informational */
export const sky: ColorScale = info;

export const brandColors = {
  joy,
  trust,
  spark,
  wonder,
  forest,
  sunrise,
  ember,
  sky,
} as const;
