/**
 * Framer Motion animation variants for the Choose Your Journey section.
 *
 * Design goals:
 * • Runs once on viewport enter (no replay on scroll-back)
 * • Staggered reveal: heading → subtitle → cards in sequence
 * • 60 FPS — only opacity + transform (GPU composited)
 * • Respects prefers-reduced-motion via `useReducedMotion()`
 * • Spring-based feel on cards for a tactile, premium result
 */

import type { Variants } from 'framer-motion';

// ---------------------------------------------------------------------------
// Section entrance
// ---------------------------------------------------------------------------

/** Fade + slight upward drift for the overall section container */
export const sectionVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.4,
      ease: 'easeOut',
      when: 'beforeChildren',
      staggerChildren: 0.12,
    },
  },
};

// ---------------------------------------------------------------------------
// Heading
// ---------------------------------------------------------------------------

/** Heading slides up from below with a soft ease */
export const headingVariants: Variants = {
  hidden: { opacity: 0, y: 28 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.65,
      ease: [0.25, 0.46, 0.45, 0.94],
    },
  },
};

// ---------------------------------------------------------------------------
// Subtitle
// ---------------------------------------------------------------------------

export const subtitleVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.55,
      ease: [0.25, 0.46, 0.45, 0.94],
    },
  },
};

// ---------------------------------------------------------------------------
// Grid
// ---------------------------------------------------------------------------

/** Stagger wrapper for the card list */
export const gridVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.08,
    },
  },
};

// ---------------------------------------------------------------------------
// Individual card
// ---------------------------------------------------------------------------

/**
 * Cards spring in with a subtle upward pop.
 * Spring physics make the entrance feel tactile and premium.
 */
export const cardVariants: Variants = {
  hidden: { opacity: 0, y: 40, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 260,
      damping: 24,
      mass: 0.9,
    },
  },
};

// ---------------------------------------------------------------------------
// Platform number glow pulse (idle ambient animation)
// ---------------------------------------------------------------------------

export const platformNumberVariants: Variants = {
  idle: { opacity: 0.55, scale: 1 },
  glow: {
    opacity: [0.55, 0.9, 0.55],
    scale: [1, 1.04, 1],
    transition: {
      duration: 2.8,
      ease: 'easeInOut',
      repeat: Infinity,
      repeatType: 'loop',
    },
  },
};

// ---------------------------------------------------------------------------
// Arrow slide on hover (applied per-card via CSS var override)
// ---------------------------------------------------------------------------

export const CARD_HOVER_MOTION = {
  /** Y-translate on hover (px) */
  liftY: -8,
  /** Hover scale factor */
  scale: 1.025,
  /** Active/press scale factor */
  pressScale: 0.985,
  /** Arrow X slide on hover (px) */
  arrowSlideX: 8,
  /** Transition duration (ms) */
  durationMs: 300,
  /** Press feedback duration (ms) */
  pressDurationMs: 110,
} as const;

// ---------------------------------------------------------------------------
// Reduced-motion fallback — zero transforms, keep opacity fade only
// ---------------------------------------------------------------------------

export const reducedMotionCardVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.4, ease: 'easeOut' },
  },
};

export const reducedMotionHeadingVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.35, ease: 'easeOut' },
  },
};
