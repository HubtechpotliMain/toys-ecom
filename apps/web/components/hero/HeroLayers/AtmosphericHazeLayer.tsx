import { memo, type CSSProperties } from 'react';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { HAZE_MOTION } from '@/components/hero/HeroLayers/atmospheric-haze.constants';
import styles from '@/components/hero/HeroLayers/atmospheric-haze-layer.module.css';

/** Cinematic morning haze — depth bed for future train steam (Task 3.5) */
export const AtmosphericHazeLayer = memo(function AtmosphericHazeLayer() {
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
          <div className={styles.sunAccent} data-hero-haze-sun aria-hidden />
        </div>
      </div>
    </HeroLayerShell>
  );
});
