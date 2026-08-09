import {
  DUST_COLORS,
  DUST_OPACITY,
  type DustBreakpoint,
  type DustDepth,
} from '@/components/hero/HeroLayers/atmospheric-dust.constants';

export interface AtmosphericDustSpec {
  id: number;
  depth: DustDepth;
  top: number;
  left: number;
  size: number;
  color: (typeof DUST_COLORS)[number];
  opacityMin: number;
  opacityMax: number;
  duration: number;
  delay: number;
  driftX: number;
  driftY: number;
  minBreakpoint: DustBreakpoint;
}

/**
 * Fixed sunlit dust field — 10 mobile · 15 tablet · 20 desktop.
 * Positions avoid hero typography (desktop left ~5%, mobile center heading).
 * Sun paths: upper-right, center shaft, platform zone.
 */
export const ATMOSPHERIC_DUST_FIELD: AtmosphericDustSpec[] = [
  // Mobile base (10)
  { id: 1, depth: 'far', top: 8, left: 74, size: 1, color: DUST_COLORS[0], opacityMin: DUST_OPACITY.min, opacityMax: 0.04, duration: 34, delay: 0, driftX: 3, driftY: -15, minBreakpoint: 'mobile' },
  { id: 2, depth: 'far', top: 12, left: 86, size: 1.5, color: DUST_COLORS[1], opacityMin: DUST_OPACITY.min, opacityMax: 0.05, duration: 32, delay: 7, driftX: -2, driftY: -16, minBreakpoint: 'mobile' },
  { id: 3, depth: 'far', top: 6, left: 62, size: 1, color: DUST_COLORS[2], opacityMin: DUST_OPACITY.min, opacityMax: 0.04, duration: 35, delay: 14, driftX: 4, driftY: -14, minBreakpoint: 'mobile' },
  { id: 4, depth: 'medium', top: 20, left: 80, size: 2, color: DUST_COLORS[0], opacityMin: 0.04, opacityMax: 0.06, duration: 26, delay: 2, driftX: 5, driftY: -18, minBreakpoint: 'mobile' },
  { id: 5, depth: 'medium', top: 26, left: 70, size: 2.5, color: DUST_COLORS[1], opacityMin: 0.04, opacityMax: 0.07, duration: 24, delay: 9, driftX: -4, driftY: -20, minBreakpoint: 'mobile' },
  { id: 6, depth: 'medium', top: 18, left: 90, size: 2, color: DUST_COLORS[2], opacityMin: 0.04, opacityMax: 0.06, duration: 27, delay: 5, driftX: 6, driftY: -19, minBreakpoint: 'mobile' },
  { id: 7, depth: 'medium', top: 32, left: 76, size: 2, color: DUST_COLORS[0], opacityMin: 0.04, opacityMax: 0.07, duration: 25, delay: 11, driftX: -5, driftY: -17, minBreakpoint: 'mobile' },
  { id: 8, depth: 'near', top: 50, left: 72, size: 3, color: DUST_COLORS[1], opacityMin: 0.05, opacityMax: 0.08, duration: 20, delay: 3, driftX: 4, driftY: -20, minBreakpoint: 'mobile' },
  { id: 9, depth: 'near', top: 54, left: 84, size: 3.5, color: DUST_COLORS[2], opacityMin: 0.05, opacityMax: 0.07, duration: 19, delay: 8, driftX: -3, driftY: -18, minBreakpoint: 'mobile' },
  { id: 10, depth: 'near', top: 46, left: 64, size: 3, color: DUST_COLORS[0], opacityMin: 0.05, opacityMax: 0.08, duration: 21, delay: 16, driftX: 5, driftY: -20, minBreakpoint: 'mobile' },

  // Tablet (+5 → 15)
  { id: 11, depth: 'far', top: 15, left: 78, size: 1.5, color: DUST_COLORS[1], opacityMin: DUST_OPACITY.min, opacityMax: 0.05, duration: 31, delay: 4, driftX: -3, driftY: -17, minBreakpoint: 'tablet' },
  { id: 12, depth: 'medium', top: 24, left: 58, size: 2.5, color: DUST_COLORS[2], opacityMin: 0.04, opacityMax: 0.07, duration: 23, delay: 12, driftX: 4, driftY: -20, minBreakpoint: 'tablet' },
  { id: 13, depth: 'medium', top: 36, left: 88, size: 2, color: DUST_COLORS[0], opacityMin: 0.04, opacityMax: 0.06, duration: 28, delay: 6, driftX: -6, driftY: -16, minBreakpoint: 'tablet' },
  { id: 14, depth: 'near', top: 58, left: 68, size: 3.5, color: DUST_COLORS[1], opacityMin: 0.05, opacityMax: 0.08, duration: 18, delay: 10, driftX: 3, driftY: -19, minBreakpoint: 'tablet' },
  { id: 15, depth: 'far', top: 10, left: 52, size: 1, color: DUST_COLORS[2], opacityMin: DUST_OPACITY.min, opacityMax: 0.04, duration: 33, delay: 18, driftX: 2, driftY: -15, minBreakpoint: 'tablet' },

  // Desktop (+5 → 20)
  { id: 16, depth: 'far', top: 7, left: 68, size: 1, color: DUST_COLORS[0], opacityMin: DUST_OPACITY.min, opacityMax: 0.05, duration: 30, delay: 13, driftX: -4, driftY: -16, minBreakpoint: 'desktop' },
  { id: 17, depth: 'medium', top: 22, left: 92, size: 2, color: DUST_COLORS[1], opacityMin: 0.04, opacityMax: 0.07, duration: 26, delay: 1, driftX: 6, driftY: -20, minBreakpoint: 'desktop' },
  { id: 18, depth: 'medium', top: 30, left: 54, size: 2.5, color: DUST_COLORS[2], opacityMin: 0.04, opacityMax: 0.06, duration: 24, delay: 15, driftX: -5, driftY: -18, minBreakpoint: 'desktop' },
  { id: 19, depth: 'near', top: 56, left: 90, size: 4, color: DUST_COLORS[0], opacityMin: 0.05, opacityMax: DUST_OPACITY.max, duration: 22, delay: 7, driftX: -4, driftY: -20, minBreakpoint: 'desktop' },
  { id: 20, depth: 'near', top: 48, left: 78, size: 3, color: DUST_COLORS[1], opacityMin: 0.05, opacityMax: 0.07, duration: 20, delay: 20, driftX: 5, driftY: -19, minBreakpoint: 'desktop' },
];
