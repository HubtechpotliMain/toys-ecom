import { memo } from 'react';
import { StationHallLayerShell } from './StationHallLayerShell';
import { STATION_HALL_Z } from './station-hall-z';

/**
 * Layer 3 — Warm Luxury Background Gradient Overlay
 *
 * A restrained amber wash lowers the artwork's brightness while a faint
 * central radial lift keeps the content zone readable. Both remain translucent
 * enough for the ceiling, pillars, and marble detail to read clearly.
 */
export const StationHallWarmOverlay = memo(function StationHallWarmOverlay() {
  return (
    <StationHallLayerShell z={STATION_HALL_Z.warmOverlay} label="warmOverlay">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 54% 64% at 50% 46%, rgba(255, 246, 224, 0.08) 0%, rgba(117, 72, 25, 0.025) 62%, rgba(77, 43, 12, 0.07) 100%), linear-gradient(180deg, rgba(91, 54, 18, 0.06) 0%, rgba(116, 72, 27, 0.035) 48%, rgba(72, 41, 13, 0.075) 100%)',
        }}
      />
    </StationHallLayerShell>
  );
});
