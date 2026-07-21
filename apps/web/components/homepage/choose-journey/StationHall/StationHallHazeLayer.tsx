'use client';

import { memo } from 'react';
import { useReducedMotion } from 'framer-motion';
import { StationHallLayerShell } from './StationHallLayerShell';
import { STATION_HALL_Z } from './station-hall-z';
import styles from './station-hall-haze.module.css';

/**
 * Layer 4 — Station Hall Atmospheric Haze
 *
 * Soft volumetric morning haze — warm ivory/gold tones, never grey or blue.
 * Four components mirror the Hero's AtmosphericHazeLayer sub-layers:
 *
 *   ceilingHaze    — Wide soft wash along the top (mimics dusty upper air).
 *   pillarHazeLeft — Edge-hugging warm cloud behind left pillars.
 *   pillarHazeRight — Mirror of the left.
 *   floorMist      — Low-lying warmth rising from the heated marble floor.
 *
 * The field's CSS mask keeps the center content zone (40–60% width, 40–75% height)
 * at reduced opacity so future React components render cleanly on top.
 *
 * The drift wrapper uses a slow 160 s translate3d cycle — purely GPU composited.
 * Under reduced-motion the drift animation is removed; haze layers stay static.
 */
export const StationHallHazeLayer = memo(function StationHallHazeLayer() {
  const reducedMotion = useReducedMotion() === true;

  return (
    <StationHallLayerShell z={STATION_HALL_Z.haze} label="haze">
      <div
        className={styles.field}
        aria-hidden
        data-sh-haze-field
      >
        <div
          className={styles.drift}
          data-sh-haze-drift
          style={reducedMotion ? { animation: 'none' } : undefined}
        >
          {/* Ceiling wash */}
          <div className={styles.ceilingHaze} data-sh-haze="ceiling" />
          {/* Left pillar edge */}
          <div className={styles.pillarHazeLeft} data-sh-haze="pillar-left" />
          {/* Right pillar edge */}
          <div className={styles.pillarHazeRight} data-sh-haze="pillar-right" />
          {/* Floor mist */}
          <div className={styles.floorMist} data-sh-haze="floor" />
        </div>
      </div>
    </StationHallLayerShell>
  );
});
