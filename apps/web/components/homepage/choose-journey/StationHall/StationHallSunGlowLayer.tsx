'use client';

import { memo } from 'react';
import { useReducedMotion } from 'framer-motion';
import { StationHallLayerShell } from './StationHallLayerShell';
import { STATION_HALL_Z } from './station-hall-z';
import styles from './station-hall-sun-glow.module.css';

/**
 * Layer 3 — Station Hall Sun Glow
 *
 * Simulates warm morning sunlight entering the station hall through
 * tall arched windows and skylights:
 *
 *   sunShaft      — Primary angled beam, top-left → mid-right.
 *   sunShaftRight — Secondary softer beam from top-right.
 *   floorReflect  — Warm golden pool on the marble floor.
 *   ceilingBloom  — Diffuse warm glow on the vaulted ceiling.
 *   glassFlare    — Rare sweeping specular from the window panes.
 *
 * All sub-layers breathe on prime-number cycle durations (19, 23, 17, 29, 13 s)
 * to prevent synchronisation, identical to the Hero's MorningLightLayer pattern.
 *
 * Reduced-motion: glassFlare is hidden entirely; remaining glows are frozen
 * at a mid-point opacity (no animation) as per the Hero convention.
 */
export const StationHallSunGlowLayer = memo(function StationHallSunGlowLayer() {
  const reducedMotion = useReducedMotion() === true;

  return (
    <StationHallLayerShell z={STATION_HALL_Z.sunGlow} label="sunGlow">
      <div className={styles.frame} aria-hidden>
        {/* Primary angled sun shaft from top-left window bank */}
        <div className={styles.sunShaft} />

        {/* Secondary softer shaft from top-right */}
        <div className={styles.sunShaftRight} />

        {/* Warm marble floor reflection */}
        <div className={styles.floorReflect} />

        {/* Vaulted ceiling warm bloom */}
        <div className={styles.ceilingBloom} />

        {/* Glass window flare — skipped under reduced-motion */}
        {!reducedMotion && <div className={styles.glassFlare} />}
      </div>
    </StationHallLayerShell>
  );
});
