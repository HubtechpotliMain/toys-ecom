/**
 * Milestone 7 — Train Environmental Effects Configuration.
 *
 * All particle/effect parameters in one place.
 * Tuning guide:
 *   • opacity values are MAXIMUMS — actual particles use a fraction of this
 *   • all timing is absolute ms from component mount (matches HERO_TIMELINE)
 *   • particle counts are intentionally low — subtlety is the goal
 */

import { HERO_TIMELINE } from '@/components/hero/motion/HeroTimeline';

/** Braking begins at ~80% of the 3000ms travel (t=2900ms abs) */
const BRAKE_ENGAGE_MS = HERO_TIMELINE.trainEnter + HERO_TIMELINE.trainDuration * 0.8;

export const TRAIN_EFFECTS_CONFIG = {
  /**
   * Effect 1 — Brake Dust
   * Tiny light-brown particles near wheels when speed drops below ~20%.
   * Should be barely visible — "felt" not "seen".
   */
  brakeDust: {
    particleCount: 14,
    maxOpacity: 0.08,          // 5–10% — very soft
    minSizePx: 1.5,
    maxSizePx: 4,
    startMs: BRAKE_ENGAGE_MS,   // abs ms ~ 2900
    durationMsMin: 700,
    durationMsMax: 1200,
    color: [180, 155, 110] as [number, number, number], // light brown
    spreadXPx: 120,             // horizontal scatter zone
    spreadYPx: 28,              // vertical scatter zone
    blurPx: 1.5,
  },

  /**
   * Effect 4 — Tiny Wheel Dust
   * Microscopic dust at rail contact point during final braking.
   * Quick flash — barely perceptible.
   */
  wheelDust: {
    particleCount: 18,
    maxOpacity: 0.07,           // ~7% max
    minSizePx: 1,
    maxSizePx: 3,
    startMs: HERO_TIMELINE.trainStop - 250, // 250ms before full stop
    durationMsMin: 200,
    durationMsMax: 500,
    color: [150, 120, 80] as [number, number, number], // darker brown
    spreadXPx: 70,
    spreadYPx: 12,
    blurPx: 0.8,
  },

  /**
   * Effect 2 — Brake Mist
   * Faint metallic mist when train fully stops.
   * Slow upward drift, very light gray.
   */
  brakeMist: {
    particleCount: 8,
    maxOpacity: 0.055,          // 3–7%
    minSizePx: 14,
    maxSizePx: 38,
    startMs: HERO_TIMELINE.trainStop + 60,  // just after stop
    durationMs: 1800,           // 1–2s
    color: [200, 205, 210] as [number, number, number], // light metallic gray
    blurPx: 6,
    driftYPx: -22,              // upward
    driftXRangePx: 8,           // slight horizontal wobble
    spreadXPx: 100,
    spreadYPx: 14,
  },

  /**
   * Effect 3 — Engine Steam
   * Thin white steam from underside / pressure valves after stopping.
   * Single one-shot cycle — does NOT repeat.
   */
  engineSteam: {
    plumeCount: 5,
    maxOpacity: 0.09,           // very transparent white
    minSizePx: 18,
    maxSizePx: 55,
    startMs: HERO_TIMELINE.trainStop + 150,
    durationMs: 2400,           // fades over ~2.4s
    color: [240, 243, 248] as [number, number, number], // near-white
    blurPx: 8,
    driftYPx: -38,              // slow upward
    turbulenceRangePx: 10,      // Perlin-like drift
    spreadXPx: 180,
    spreadYPx: 8,
  },

  /**
   * Effect 5 — Heat Distortion
   * SVG feTurbulence displacement — almost invisible background shimmer.
   * Active while train is stopped (trainStop → trainStop + 2000ms).
   */
  heatDistortion: {
    startMs: HERO_TIMELINE.trainStop + 200,
    durationMs: 2000,
    baseFrequency: 0.025,       // very low freq → gentle shimmer
    scale: 1.8,                 // displacement scale px — nearly imperceptible
    maxOpacity: 0.55,           // opacity of the distortion overlay
  },
} as const;

/** Public type for consumers */
export type TrainEffectsConfig = typeof TRAIN_EFFECTS_CONFIG;
