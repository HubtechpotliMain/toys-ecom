import { memo } from 'react';
import { StationHallLayerShell } from './StationHallLayerShell';
import { STATION_HALL_Z } from './station-hall-z';
import styles from './station-hall-sun-glow.module.css';

/**
 * Layer 3 — static station-hall sunlight
 *
 * Lightweight radial gradients add a soft ceiling bloom and marble reflection.
 * This layer is intentionally static: no filters, animation, or repaint loop.
 */
export const StationHallSunGlowLayer = memo(function StationHallSunGlowLayer() {
  return (
    <StationHallLayerShell z={STATION_HALL_Z.sunGlow} label="sunGlow">
      <div className={styles.glow} aria-hidden />
    </StationHallLayerShell>
  );
});
