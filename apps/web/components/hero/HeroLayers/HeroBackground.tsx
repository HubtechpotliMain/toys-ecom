'use client';

import { memo } from 'react';
import Image from 'next/image';
import { useReducedMotion } from 'framer-motion';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import {
  HERO_BACKGROUND_PATHS,
} from '@/components/hero/HeroLayers/hero-background.constants';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { useHasMounted } from '@/components/hero/hooks/useHasMounted';
import { useHeroTimeline } from '@/components/hero/hooks/useHeroTimeline';
import { HERO_TIMELINE } from '@/components/hero/motion/HeroTimeline';
import styles from '@/components/hero/HeroLayers/hero-background-layer.module.css';
import { cn } from '@/lib/utils';

/**
 * Station backdrop — dual desktop plates.
 * Before (empty) crossfades to After (toys) once the train parks,
 * while the consist covers the platform so the swap stays invisible.
 */
export const HeroBackground = memo(function HeroBackground() {
  const mounted = useHasMounted();
  const reducedMotion = useReducedMotion() === true;
  const timeline = useHeroTimeline();
  const drift = mounted && !reducedMotion;
  const showAfter = timeline.showAfterArrival;
  const fadeMs = HERO_TIMELINE.bgCrossfadeDuration;

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.background} layer="background">
      <div className="absolute inset-0" aria-hidden>
        {/* Mobile — single plate (no after art yet) */}
        <div className={cn(styles.frame, 'lg:hidden')}>
          <div className={styles.staticLayer}>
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
          <div className={cn(styles.driftLayer, styles.layer1, drift && styles.layer1Active)}>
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
          <div className={cn(styles.driftLayer, styles.layer2, drift && styles.layer2Active)}>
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
          <div className={cn(styles.driftLayer, styles.layer3, drift && styles.layer3Active)}>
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
          <div className={styles.platformWash} />
        </div>

        {/* Desktop — before + after crossfade */}
        <div className={cn(styles.frame, 'hidden lg:block')}>
          {/* BEFORE stack (z lower) */}
          <div
            className={styles.plateStack}
            data-hero-bg-plate="before"
            style={{
              opacity: showAfter ? 0 : 1,
              transition: reducedMotion
                ? 'none'
                : `opacity ${fadeMs}ms ease-in-out`,
            }}
          >
            <div className={styles.staticLayer}>
              <Image
                src={HERO_BACKGROUND_PATHS.desktop.before.webp}
                alt=""
                fill
                priority
                quality={100}
                unoptimized
                sizes="100vw"
                className={styles.image}
              />
            </div>
            <div className={cn(styles.driftLayer, styles.layer1, drift && styles.layer1Active)}>
              <Image
                src={HERO_BACKGROUND_PATHS.desktop.before.webp}
                alt=""
                fill
                priority
                quality={100}
                unoptimized
                sizes="100vw"
                className={styles.image}
              />
            </div>
            <div className={cn(styles.driftLayer, styles.layer2, drift && styles.layer2Active)}>
              <Image
                src={HERO_BACKGROUND_PATHS.desktop.before.webp}
                alt=""
                fill
                priority
                quality={100}
                unoptimized
                sizes="100vw"
                className={styles.image}
              />
            </div>
            <div className={cn(styles.driftLayer, styles.layer3, drift && styles.layer3Active)}>
              <Image
                src={HERO_BACKGROUND_PATHS.desktop.before.webp}
                alt=""
                fill
                priority
                quality={100}
                unoptimized
                sizes="100vw"
                className={styles.image}
              />
            </div>
            <div className={styles.platformWash} />
          </div>

          {/* AFTER stack (z higher) — preloaded from first paint, opacity 0 until stop */}
          <div
            className={cn(styles.plateStack, styles.plateAfter)}
            data-hero-bg-plate="after"
            style={{
              opacity: showAfter ? 1 : 0,
              transition: reducedMotion
                ? 'none'
                : `opacity ${fadeMs}ms ease-in-out`,
            }}
          >
            <div className={styles.staticLayer}>
              <Image
                src={HERO_BACKGROUND_PATHS.desktop.after.webp}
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
      </div>
    </HeroLayerShell>
  );
});
