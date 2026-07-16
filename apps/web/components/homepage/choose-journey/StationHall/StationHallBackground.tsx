'use client';

import { memo } from 'react';

import { StationHallBaseLayer }           from './StationHallBaseLayer';
import { StationHallImageLayer }          from './StationHallImageLayer';
import { StationHallSunGlowLayer }        from './StationHallSunGlowLayer';
import { StationHallHazeLayer }           from './StationHallHazeLayer';
import { StationHallDustLayer, StationHallVignetteLayer } from './StationHallDustVignetteLayers';

/**
 * StationHallBackground
 *
 * The complete layered environment for the "Choose Your Journey" section.
 * Designed as an empty movie set — all architectural detail, no content.
 *
 * Layer stack (bottom → top):
 *
 *   1. StationHallBaseLayer     — CSS cream-to-gold gradient (always visible)
 *   2. StationHallImageLayer    — AVIF/WebP hall image (skipped until assets ready)
 *   3. StationHallSunGlowLayer  — CSS sun shaft + floor + ceiling + flare
 *   4. StationHallHazeLayer     — Atmospheric haze (ceiling, pillars, floor)
 *   5. StationHallDustLayer     — Sunlit dust motes (edge-biased)
 *   6. StationHallVignetteLayer — Edge vignette + top/bottom section fades
 *
 * The section's content (heading, platform cards) is rendered ABOVE all layers
 * at z-index 10 by ChooseJourneySection — this component only manages z 1–6.
 *
 * Environment principles:
 *   • Center zone kept clear — no decorative objects between 25%–75% width
 *   • Warm cream/gold palette matches and continues the Hero's morning atmosphere
 *   • All animations are GPU-composited (opacity + transform only)
 *   • prefers-reduced-motion respected in every layer
 *   • Zero layout shift — all layers are position:absolute inset-0
 */
export const StationHallBackground = memo(function StationHallBackground() {
  return (
    <>
      {/* Layer 1 */}
      <StationHallBaseLayer />

      {/* Layer 2 — no-op until STATION_HALL_ASSETS_READY = true */}
      <StationHallImageLayer />

      {/* Layer 3 */}
      <StationHallSunGlowLayer />

      {/* Layer 4 */}
      <StationHallHazeLayer />

      {/* Layer 5 */}
      <StationHallDustLayer />

      {/* Layer 6 */}
      <StationHallVignetteLayer />
    </>
  );
});
