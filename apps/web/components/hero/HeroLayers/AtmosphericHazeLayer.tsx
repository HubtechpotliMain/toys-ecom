'use client';

import { memo, type CSSProperties } from 'react';
import { useReducedMotion } from 'framer-motion';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { HAZE_MOTION } from '@/components/hero/HeroLayers/atmospheric-haze.constants';
import { useHasMounted } from '@/components/hero/hooks/useHasMounted';
import styles from '@/components/hero/HeroLayers/atmospheric-haze-layer.module.css';
import { cn } from '@/lib/utils';

/** Cinematic morning haze + sunlight breath from 1.2s */
export const AtmosphericHazeLayer = memo(function AtmosphericHazeLayer() {
  const mounted = useHasMounted();
  const reducedMotion = useReducedMotion() === true;
  const sunBreath = mounted && !reducedMotion;

  const driftStyle = {
    animationDuration: `${HAZE_MOTION.durationSeconds}s`,
  } as CSSProperties;

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.atmosphericHaze} layer="atmosphericHaze">
      <div className={styles.field} data-hero-haze-field aria-hidden="true">
        <div className={styles.drift} data-hero-haze-drift style={driftStyle}>
          <div className={styles.platformGlow} data-hero-haze-platform aria-hidden />
          <div className={styles.trackGlow} data-hero-haze-track aria-hidden />
          <div className={styles.stationLift} data-hero-haze-lift aria-hidden />
          <div
            className={cn(styles.sunAccent, sunBreath && styles.sunBreath)}
            data-hero-haze-sun
            aria-hidden
          />
        </div>
      </div>
    </HeroLayerShell>
  );
});
