import { memo } from 'react';
import { StationHallLayerShell } from './StationHallLayerShell';
import { STATION_HALL_Z } from './station-hall-z';
import styles from './station-hall-vignette.module.css';

/**
 * Layer 4 — static edge vignette and section transition fades.
 */
export const StationHallVignetteLayer = memo(function StationHallVignetteLayer() {
  return (
    <StationHallLayerShell z={STATION_HALL_Z.vignette} label="vignette">
      <div className={styles.frame} aria-hidden>
        <div className={styles.edge} />
        <div className={styles.topTransition} />
        <div className={styles.bottomTransition} />
      </div>
    </StationHallLayerShell>
  );
});
