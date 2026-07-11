/** Premium atmospheric dust — motion & visual tokens (Task 3.4) */

export const DUST_DEPTH = ['far', 'medium', 'near'] as const;
export type DustDepth = (typeof DUST_DEPTH)[number];

export const DUST_BREAKPOINT = ['mobile', 'tablet', 'desktop'] as const;
export type DustBreakpoint = (typeof DUST_BREAKPOINT)[number];

/** Target counts per viewport — enforced in dust field data */
export const DUST_COUNT = {
  mobile: { min: 8, max: 12, target: 10 },
  tablet: { min: 14, max: 18, target: 15 },
  desktop: { min: 18, max: 22, target: 20 },
} as const;

export const DUST_SIZE_PX = {
  min: 1,
  max: 4,
} as const;

export const DUST_OPACITY = {
  min: 0.03,
  max: 0.08,
} as const;

export const DUST_MOTION = {
  driftXMax: 6,
  driftY: -20,
  scaleMin: 1,
  scalePeak: 1.05,
  durationMin: 18,
  durationMax: 35,
  blurPx: 0.5,
} as const;

/** Warm morning ivory — avoid pure white */
export const DUST_COLORS = [
  'rgba(255, 245, 228, 1)',
  'rgba(255, 250, 240, 1)',
  'rgba(255, 240, 210, 1)',
] as const;

/** Depth profile — far = slowest/smallest, near = faster/larger */
export const DUST_DEPTH_PROFILE: Record<
  DustDepth,
  {
    sizeRange: [number, number];
    durationRange: [number, number];
    opacityMaxRange: [number, number];
    driftYRange: [number, number];
  }
> = {
  far: {
    sizeRange: [1, 1.5],
    durationRange: [30, 35],
    opacityMaxRange: [0.04, 0.05],
    driftYRange: [-14, -18],
  },
  medium: {
    sizeRange: [2, 2.5],
    durationRange: [24, 28],
    opacityMaxRange: [0.05, 0.07],
    driftYRange: [-16, -20],
  },
  near: {
    sizeRange: [3, 4],
    durationRange: [18, 22],
    opacityMaxRange: [0.06, 0.08],
    driftYRange: [-18, -20],
  },
};
