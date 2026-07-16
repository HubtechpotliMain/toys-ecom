/**
 * Station Hall — dust particle field data.
 *
 * Mirrors the Hero's atmospheric-dust.data.ts pattern exactly.
 *
 * Design constraints for the station hall interior:
 * • Dust is concentrated in sunbeam shafts (left-edge, right-edge, top-center)
 * • Center 40–50% kept sparse — React components will live there
 * • Warmer color temperature than Hero dust (interior vs. exterior morning)
 * • Opacity range stays ultra-subtle — 0.04 to 0.12 max
 *
 * Breakpoint counts (matching Hero conventions):
 *   Mobile:  12 particles (all visible)
 *   Tablet:  +6 = 18 particles
 *   Desktop: +6 = 24 particles
 */

export type DustBreakpoint = 'mobile' | 'tablet' | 'desktop';
export type DustDepth = 'far' | 'medium' | 'near';

export interface StationDustSpec {
  id: number;
  depth: DustDepth;
  /** Percentage from top */
  top: number;
  /** Percentage from left */
  left: number;
  /** Diameter in px */
  size: number;
  /** CSS color string */
  color: string;
  opacityMin: number;
  opacityMax: number;
  /** Float animation duration (s) */
  duration: number;
  /** Animation delay (s) */
  delay: number;
  /** Horizontal drift distance (px, signed) */
  driftX: number;
  /** Vertical drift distance (px, negative = upward) */
  driftY: number;
  minBreakpoint: DustBreakpoint;
}

/**
 * Warm sunlit interior dust — ivory / amber tones.
 * Positions are biased heavily toward the left (0–25%) and right (75–100%)
 * edges to leave the center clear for future content.
 */
const C = {
  warmIvory: 'rgba(255, 248, 232, 1)',
  warmAmber: 'rgba(255, 235, 190, 1)',
  warmGold:  'rgba(255, 220, 150, 1)',
} as const;

export const STATION_DUST_FIELD: StationDustSpec[] = [
  // ── Mobile base (12 motes) ───────────────────────────────────────────────
  // Left sunbeam shaft (0–22%)
  { id: 1,  depth: 'near',   top: 18, left: 5,  size: 3,   color: C.warmAmber,  opacityMin: 0.06, opacityMax: 0.12, duration: 22, delay: 0,    driftX:  3,  driftY: -18, minBreakpoint: 'mobile' },
  { id: 2,  depth: 'medium', top: 35, left: 12, size: 2,   color: C.warmIvory,  opacityMin: 0.05, opacityMax: 0.10, duration: 28, delay: 4,    driftX: -2,  driftY: -16, minBreakpoint: 'mobile' },
  { id: 3,  depth: 'far',    top: 55, left: 8,  size: 1.5, color: C.warmGold,   opacityMin: 0.04, opacityMax: 0.08, duration: 34, delay: 10,   driftX:  4,  driftY: -14, minBreakpoint: 'mobile' },
  { id: 4,  depth: 'near',   top: 72, left: 18, size: 2.5, color: C.warmAmber,  opacityMin: 0.05, opacityMax: 0.10, duration: 20, delay: 6,    driftX:  2,  driftY: -20, minBreakpoint: 'mobile' },
  // Right sunbeam shaft (78–100%)
  { id: 5,  depth: 'near',   top: 22, left: 88, size: 3,   color: C.warmAmber,  opacityMin: 0.06, opacityMax: 0.11, duration: 21, delay: 2,    driftX: -3,  driftY: -19, minBreakpoint: 'mobile' },
  { id: 6,  depth: 'medium', top: 40, left: 92, size: 2,   color: C.warmIvory,  opacityMin: 0.05, opacityMax: 0.09, duration: 26, delay: 8,    driftX:  2,  driftY: -17, minBreakpoint: 'mobile' },
  { id: 7,  depth: 'far',    top: 60, left: 82, size: 1.5, color: C.warmGold,   opacityMin: 0.04, opacityMax: 0.08, duration: 32, delay: 14,   driftX: -4,  driftY: -15, minBreakpoint: 'mobile' },
  { id: 8,  depth: 'near',   top: 76, left: 95, size: 2.5, color: C.warmAmber,  opacityMin: 0.05, opacityMax: 0.10, duration: 19, delay: 3,    driftX: -2,  driftY: -20, minBreakpoint: 'mobile' },
  // Top-center ceiling shaft (30–70% — upper area only, well above content)
  { id: 9,  depth: 'far',    top: 8,  left: 35, size: 1,   color: C.warmIvory,  opacityMin: 0.03, opacityMax: 0.07, duration: 36, delay: 12,   driftX:  1,  driftY: -12, minBreakpoint: 'mobile' },
  { id: 10, depth: 'far',    top: 12, left: 55, size: 1,   color: C.warmGold,   opacityMin: 0.03, opacityMax: 0.06, duration: 38, delay: 18,   driftX: -1,  driftY: -13, minBreakpoint: 'mobile' },
  { id: 11, depth: 'medium', top: 20, left: 42, size: 2,   color: C.warmAmber,  opacityMin: 0.04, opacityMax: 0.08, duration: 30, delay: 7,    driftX:  2,  driftY: -16, minBreakpoint: 'mobile' },
  { id: 12, depth: 'medium', top: 16, left: 68, size: 1.5, color: C.warmIvory,  opacityMin: 0.04, opacityMax: 0.07, duration: 33, delay: 15,   driftX: -2,  driftY: -14, minBreakpoint: 'mobile' },

  // ── Tablet additions (+6 = 18) ───────────────────────────────────────────
  { id: 13, depth: 'near',   top: 48, left: 4,  size: 3.5, color: C.warmGold,   opacityMin: 0.06, opacityMax: 0.12, duration: 23, delay: 1,    driftX:  4,  driftY: -18, minBreakpoint: 'tablet' },
  { id: 14, depth: 'medium', top: 64, left: 20, size: 2,   color: C.warmAmber,  opacityMin: 0.05, opacityMax: 0.09, duration: 27, delay: 9,    driftX: -3,  driftY: -15, minBreakpoint: 'tablet' },
  { id: 15, depth: 'near',   top: 50, left: 96, size: 3,   color: C.warmIvory,  opacityMin: 0.06, opacityMax: 0.11, duration: 20, delay: 5,    driftX: -4,  driftY: -19, minBreakpoint: 'tablet' },
  { id: 16, depth: 'medium', top: 68, left: 78, size: 2.5, color: C.warmGold,   opacityMin: 0.05, opacityMax: 0.10, duration: 25, delay: 11,   driftX:  3,  driftY: -16, minBreakpoint: 'tablet' },
  { id: 17, depth: 'far',    top: 6,  left: 28, size: 1,   color: C.warmAmber,  opacityMin: 0.03, opacityMax: 0.07, duration: 35, delay: 16,   driftX:  2,  driftY: -12, minBreakpoint: 'tablet' },
  { id: 18, depth: 'far',    top: 10, left: 62, size: 1,   color: C.warmIvory,  opacityMin: 0.03, opacityMax: 0.06, duration: 37, delay: 20,   driftX: -1,  driftY: -11, minBreakpoint: 'tablet' },

  // ── Desktop additions (+6 = 24) ──────────────────────────────────────────
  { id: 19, depth: 'near',   top: 85, left: 10, size: 4,   color: C.warmGold,   opacityMin: 0.07, opacityMax: 0.12, duration: 18, delay: 0,    driftX:  5,  driftY: -20, minBreakpoint: 'desktop' },
  { id: 20, depth: 'near',   top: 82, left: 90, size: 3.5, color: C.warmAmber,  opacityMin: 0.06, opacityMax: 0.11, duration: 19, delay: 3,    driftX: -5,  driftY: -20, minBreakpoint: 'desktop' },
  { id: 21, depth: 'medium', top: 30, left: 2,  size: 2,   color: C.warmIvory,  opacityMin: 0.04, opacityMax: 0.09, duration: 29, delay: 7,    driftX:  3,  driftY: -17, minBreakpoint: 'desktop' },
  { id: 22, depth: 'medium', top: 28, left: 98, size: 2.5, color: C.warmGold,   opacityMin: 0.04, opacityMax: 0.09, duration: 31, delay: 13,   driftX: -3,  driftY: -16, minBreakpoint: 'desktop' },
  { id: 23, depth: 'far',    top: 5,  left: 48, size: 1,   color: C.warmAmber,  opacityMin: 0.03, opacityMax: 0.06, duration: 40, delay: 22,   driftX:  1,  driftY: -10, minBreakpoint: 'desktop' },
  { id: 24, depth: 'far',    top: 14, left: 75, size: 1,   color: C.warmIvory,  opacityMin: 0.03, opacityMax: 0.05, duration: 42, delay: 25,   driftX: -1,  driftY: -11, minBreakpoint: 'desktop' },
];
