'use client';

import { memo, useRef } from 'react';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { useAmbientBirds } from '@/components/hero/hooks/useAmbientBirds';
import styles from '@/components/hero/HeroLayers/ambient-birds-layer.module.css';

// A simple but elegant gull silhouette
const BirdSvg = () => (
  <svg viewBox="0 0 24 24" className={styles.birdSvg} aria-hidden>
    <path d="M1 12c5-3 9-2 11 1c2-3 6-4 11-1c-5-2-9-1-11 2c-2-3-6-4-11-2z" />
  </svg>
);

export const AmbientBirdsLayer = memo(function AmbientBirdsLayer() {
  // Pool of 5 birds to handle overlapping flocks (2-3 birds per flock)
  const bird1 = useRef<HTMLDivElement>(null);
  const bird2 = useRef<HTMLDivElement>(null);
  const bird3 = useRef<HTMLDivElement>(null);
  const bird4 = useRef<HTMLDivElement>(null);
  const bird5 = useRef<HTMLDivElement>(null);
  
  const birdRefs = [bird1, bird2, bird3, bird4, bird5];

  // Starts the RAF engine to manage lifecycles and animations
  useAmbientBirds(birdRefs);

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.ambientBirds} layer="ambientBirds">
      <div className={styles.frame}>
        {birdRefs.map((ref, i) => (
          <div 
            key={i} 
            ref={ref} 
            className={styles.birdContainer}
            style={{ 
              // Randomize flap speed slightly per bird so they don't flap in unison
              '--flap-speed': `${0.3 + (i * 0.05)}s` 
            } as React.CSSProperties}
          >
            <BirdSvg />
          </div>
        ))}
      </div>
    </HeroLayerShell>
  );
});
