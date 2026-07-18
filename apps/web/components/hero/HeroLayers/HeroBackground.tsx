'use client';

import { memo } from 'react';
import Image from 'next/image';
import { useReducedMotion } from 'framer-motion';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_BACKGROUND_PATHS } from '@/components/hero/HeroLayers/hero-background.constants';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { useHasMounted } from '@/components/hero/hooks/useHasMounted';
import styles from '@/components/hero/HeroLayers/hero-background-layer.module.css';
import { cn } from '@/lib/utils';

/** 
 * Station backdrop — Layered Atmosphere.
 * Renders a static station base layer to ensure perfect train alignment,
 * and 3 independent drifting cloud layers with CSS masks and mix-blend-modes
 * to simulate volumetric depth and natural morning wind.
 */
export const HeroBackground = memo(function HeroBackground() {
  const mounted = useHasMounted();
  const reducedMotion = useReducedMotion() === true;
  const drift = mounted && !reducedMotion;

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.background} layer="background">
      <div className="absolute inset-0" aria-hidden>
        {/* Mobile */}
        <div className={cn(styles.frame, 'lg:hidden')}>
          {/* Static Station Base */}
          <div className={styles.staticLayer}>
            <Image src={HERO_BACKGROUND_PATHS.mobile.webp} alt="" fill priority quality={100} unoptimized sizes="100vw" className={styles.image} />
          </div>
          {/* Cloud Layer 1 (Closest) */}
          <div className={cn(styles.driftLayer, styles.layer1, drift && styles.layer1Active)}>
            <Image src={HERO_BACKGROUND_PATHS.mobile.webp} alt="" fill priority quality={100} unoptimized sizes="100vw" className={styles.image} />
          </div>
          {/* Cloud Layer 2 (Medium) */}
          <div className={cn(styles.driftLayer, styles.layer2, drift && styles.layer2Active)}>
            <Image src={HERO_BACKGROUND_PATHS.mobile.webp} alt="" fill priority quality={100} unoptimized sizes="100vw" className={styles.image} />
          </div>
          {/* Cloud Layer 3 (Far) */}
          <div className={cn(styles.driftLayer, styles.layer3, drift && styles.layer3Active)}>
            <Image src={HERO_BACKGROUND_PATHS.mobile.webp} alt="" fill priority quality={100} unoptimized sizes="100vw" className={styles.image} />
          </div>
          <div className={styles.platformWash} />
        </div>

        {/* Desktop */}
        <div className={cn(styles.frame, 'hidden lg:block')}>
          {/* Static Station Base */}
          <div className={styles.staticLayer}>
            <Image src={HERO_BACKGROUND_PATHS.desktop.webp} alt="" fill priority quality={100} unoptimized sizes="100vw" className={styles.image} />
          </div>
          {/* Cloud Layer 1 (Closest) */}
          <div className={cn(styles.driftLayer, styles.layer1, drift && styles.layer1Active)}>
            <Image src={HERO_BACKGROUND_PATHS.desktop.webp} alt="" fill priority quality={100} unoptimized sizes="100vw" className={styles.image} />
          </div>
          {/* Cloud Layer 2 (Medium) */}
          <div className={cn(styles.driftLayer, styles.layer2, drift && styles.layer2Active)}>
            <Image src={HERO_BACKGROUND_PATHS.desktop.webp} alt="" fill priority quality={100} unoptimized sizes="100vw" className={styles.image} />
          </div>
          {/* Cloud Layer 3 (Far) */}
          <div className={cn(styles.driftLayer, styles.layer3, drift && styles.layer3Active)}>
            <Image src={HERO_BACKGROUND_PATHS.desktop.webp} alt="" fill priority quality={100} unoptimized sizes="100vw" className={styles.image} />
          </div>
          {/* Soft platform lift — eases heavy cast shadows in the plate */}
          <div className={styles.platformWash} />
        </div>
      </div>
    </HeroLayerShell>
  );
});
