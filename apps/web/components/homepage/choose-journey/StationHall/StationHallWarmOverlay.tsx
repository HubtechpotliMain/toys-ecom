'use client';

import { memo } from 'react';
import { StationHallLayerShell } from './StationHallLayerShell';
import { STATION_HALL_Z } from './station-hall-z';

/**
 * Layer 3 — Warm Luxury Background Gradient Overlay
 *
 * Placed directly on top of the background image layer to blend it naturally
 * into the environment while improving card readability and text contrast.
 *
 * Matches the exact specification:
 * linear-gradient(180deg, rgba(255, 250, 242, 0.82), rgba(255, 248, 238, 0.72))
 */
export const StationHallWarmOverlay = memo(function StationHallWarmOverlay() {
  return (
    <StationHallLayerShell z={STATION_HALL_Z.warmOverlay} label="warmOverlay">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, rgba(255, 250, 242, 0.82), rgba(255, 248, 238, 0.72))',
        }}
      />
    </StationHallLayerShell>
  );
});
