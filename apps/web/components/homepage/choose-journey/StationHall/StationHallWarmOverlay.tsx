'use client';

import { memo } from 'react';
import { StationHallLayerShell } from './StationHallLayerShell';
import { STATION_HALL_Z } from './station-hall-z';

/**
 * Layer 3 — Warm Luxury Background Gradient Overlay
 *
 * Soft wash over the hall photo so text/cards stay readable without
 * hiding the station artwork. Kept intentionally translucent.
 */
export const StationHallWarmOverlay = memo(function StationHallWarmOverlay() {
  return (
    <StationHallLayerShell z={STATION_HALL_Z.warmOverlay} label="warmOverlay">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(255, 250, 242, 0.38) 0%, rgba(255, 248, 238, 0.22) 45%, rgba(255, 248, 238, 0.32) 100%)',
        }}
      />
    </StationHallLayerShell>
  );
});
