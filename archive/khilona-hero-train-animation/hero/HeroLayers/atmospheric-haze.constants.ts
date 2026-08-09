/** Premium atmospheric haze — motion & visual tokens (Task 3.5) */

export const HAZE_OPACITY = {
  mobile: 0.035,
  tablet: 0.05,
  desktop: 0.055,
  desktopMax: 0.06,
} as const;

/** Shared with future train steam / platform vapor */
export const HAZE_MOTION = {
  driftMaxPercent: 2,
  durationSeconds: 180,
  easing: 'ease-in-out',
} as const;

/** Warm neutral morning air — never grey or blue fog */
export const HAZE_COLORS = {
  warmLight: 'rgba(255, 250, 242, 0.05)',
  warmMid: 'rgba(255, 245, 230, 0.04)',
  warmSoft: 'rgba(255, 255, 255, 0.03)',
} as const;

export const HAZE_BLUR = {
  soft: 80,
  heavy: 110,
} as const;
