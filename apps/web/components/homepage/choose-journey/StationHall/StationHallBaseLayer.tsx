'use client';

import { memo } from 'react';
import { StationHallLayerShell } from './StationHallLayerShell';
import { STATION_HALL_Z } from './station-hall-z';
import styles from './station-hall-base.module.css';

/**
 * Layer 1 — Station Hall Base Gradient
 *
 * The foundation of the station hall environment.
 * A warm cream-to-ivory-to-amber gradient that:
 *   • Establishes the luxury colour palette immediately
 *   • Prevents any "flash of white" before other layers load
 *   • Reads through the image layer (Layer 2) via multiply blend
 *
 * No animations — this is a static, always-on backdrop.
 * The ::before pseudo-element (Desktop) adds lateral warmth for the pillars.
 */
export const StationHallBaseLayer = memo(function StationHallBaseLayer() {
  return (
    <StationHallLayerShell z={STATION_HALL_Z.baseGradient} label="baseGradient">
      <div className={styles.base} />
    </StationHallLayerShell>
  );
});
