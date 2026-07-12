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

/** Station backdrop — immediately visible; subtle cloud drift from 0.5s. */
export const HeroBackground = memo(function HeroBackground() {
  const mounted = useHasMounted();
  const reducedMotion = useReducedMotion() === true;
  const drift = mounted && !reducedMotion;

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.background} layer="background">
      <div className="absolute inset-0" aria-hidden>
        {/* Mobile */}
        <div className={cn(styles.frame, 'lg:hidden')}>
          <div className={cn(styles.drift, drift && styles.driftActive)}>
            <Image
              src={HERO_BACKGROUND_PATHS.mobile.webp}
              alt=""
              fill
              priority
              quality={100}
              unoptimized
              sizes="100vw"
              className={styles.image}
            />
          </div>
        </div>

        {/* Desktop */}
        <div className={cn(styles.frame, 'hidden lg:block')}>
          <div className={cn(styles.drift, drift && styles.driftActive)}>
            <Image
              src={HERO_BACKGROUND_PATHS.desktop.webp}
              alt=""
              fill
              priority
              quality={100}
              unoptimized
              sizes="100vw"
              className={styles.image}
            />
          </div>
        </div>
      </div>
    </HeroLayerShell>
  );
});
