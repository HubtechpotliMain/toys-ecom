import { brandMotion, brandEasing } from '@repo/config/tokens';

/** Standard ease-out for header enter animations — matches motion.ts `out` */
export const headerEaseOut = [0, 0, 0.2, 1] as const;

/** Standard delight easing for CSS transitions */
export const headerEaseDelight = brandEasing.delight;

/** Header motion durations in seconds (Framer Motion) */
export const headerMotion = {
  swift: brandMotion.swift / 1000,
  delight: brandMotion.delight / 1000,
  gentle: brandMotion.gentle / 1000,
} as const;

/** Overlay panels: mega menu, cart drawer, mobile nav, search */
export const overlayMotion = {
  openDuration: brandMotion.delight / 1000,
  closeDuration: brandMotion.swift / 1000,
  openMs: brandMotion.delight,
  closeMs: brandMotion.swift,
  ease: headerEaseOut,
} as const;

/** Micro tap / press feedback */
export const tapMotion = {
  duration: brandMotion.swift / 1000,
  ease: headerEaseOut,
} as const;

/** Staggered list item entrance */
export const staggerMotion = {
  itemDuration: brandMotion.delight / 1000,
  staggerMs: 50,
  initialDelay: 0.08,
  ease: headerEaseOut,
} as const;
