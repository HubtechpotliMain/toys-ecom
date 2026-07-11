import { brandEasing, brandMotion } from '@repo/config/tokens';

/** Hero motion tokens — reserved for layer animations in future milestones */
export const fadeFast = {
  duration: brandMotion.swift / 1000,
} as const;

export const fadeMedium = {
  duration: 0.75,
} as const;

export const fadeSlow = {
  duration: brandMotion.gentle / 1000,
} as const;

export const durationSlow = brandMotion.gentle / 1000;

export const easePremium = brandEasing.delight;
