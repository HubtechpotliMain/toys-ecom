import { memo } from 'react';

import { StationHallImageLayer }          from './StationHallImageLayer';
import { StationHallWarmOverlay }         from './StationHallWarmOverlay';
import { StationHallSunGlowLayer }        from './StationHallSunGlowLayer';
import { StationHallVignetteLayer } from './StationHallVignetteLayer';

/**
 * StationHallBackground
 *
 * The complete layered environment for the "Choose Your Journey" section.
 * Designed as an empty movie set — all architectural detail, no content.
 *
 * Layer stack (bottom → top):
 *
 *   1. StationHallImageLayer    — responsive production WebP
 *   2. StationHallWarmOverlay   — subtle linear + radial warmth
 *   3. StationHallSunGlowLayer  — static radial sunlight
 *   4. StationHallVignetteLayer — edge vignette + section transition fades
 *
 * The section's content (heading, platform cards) is rendered ABOVE all layers
 * at z-index 10 by ChooseJourneySection.
 *
 * Environment principles:
 *   • Center zone kept clear — no decorative objects between 25%–75% width
 *   • Warm cream/gold palette matches and continues the Hero's morning atmosphere
 *   • Environment is static: no animation, fixed attachment, or blur filters
 *   • Zero layout shift — all layers are position:absolute inset-0
 */
export const StationHallBackground = memo(function StationHallBackground() {
  return (
    <>
      {/* Layer 1 */}
      <StationHallImageLayer />

      {/* Layer 2 */}
      <StationHallWarmOverlay />

      {/* Layer 3 */}
      <StationHallSunGlowLayer />

      {/* Layer 4 */}
      <StationHallVignetteLayer />
    </>
  );
});
