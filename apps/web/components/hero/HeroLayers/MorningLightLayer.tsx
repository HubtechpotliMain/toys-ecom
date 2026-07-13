'use client';

import { memo } from 'react';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import styles from '@/components/hero/HeroLayers/morning-light-layer.module.css';

/**
 * MorningLightLayer
 * 
 * Orchestrates a subtle 18-second breathing light sequence on the station.
 * - Soft sun rays (overlay gradient)
 * - Glass reflection (sweeping tilted gradient)
 * - Facade highlight (soft radial bloom)
 */
export const MorningLightLayer = memo(function MorningLightLayer() {
  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.morningLight} layer="morningLight">
      <div className={styles.frame} aria-hidden="true">
        {/* 1. Soft, angled sun rays */}
        <div className={styles.sunRays} />

        {/* 2. Glass reflection sweep across the station windows */}
        <div className={styles.glassReflectionWrapper}>
          <div className={styles.glassReflectionSweep} />
        </div>

        {/* 3. Warm bloom on the facade itself */}
        <div className={styles.facadeHighlight} />
      </div>
    </HeroLayerShell>
  );
});
