'use client';

import { memo, useEffect, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_TRAIN } from '@/components/hero/HeroLayers/hero-train.constants';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import styles from '@/components/hero/HeroLayers/hero-train-layer.module.css';
import { cn } from '@/lib/utils';

/**
 * Cinematic train — right-flush park, mount-gated enter, brake dust.
 * Enter starts only after client mount so desktop never skips the slide-in.
 */
export const HeroTrainLayer = memo(function HeroTrainLayer() {
  /** Future milestone: flip to true to show open-door art without layout shift. */
  const isDoorOpen = false;
  const asset = isDoorOpen ? HERO_TRAIN.open : HERO_TRAIN.closed;
  const [enter, setEnter] = useState(false);

  useEffect(() => {
    let alive = true;
    const start = () => {
      if (alive) setEnter(true);
    };
    // Double rAF: wait until after paint so CSS animation always begins from frame 0
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(start);
    });
    return () => {
      alive = false;
      cancelAnimationFrame(id);
    };
  }, []);

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.train} layer="train">
      <div
        className={cn(styles.stack, enter && styles.enter)}
        data-hero-train-stack
        data-hero-train-enter={enter ? 'true' : 'false'}
        aria-hidden="true"
        style={
          {
            '--hero-train-mobile-width': HERO_TRAIN.mobileWidth,
            '--hero-train-tablet-width': HERO_TRAIN.tabletWidth,
            '--hero-train-desktop-width': HERO_TRAIN.desktopWidth,
            '--hero-train-mobile-bottom': HERO_TRAIN.mobileBottom,
            '--hero-train-tablet-bottom': HERO_TRAIN.tabletBottom,
            '--hero-train-desktop-bottom': HERO_TRAIN.desktopBottom,
            '--hero-train-enter-duration': `${HERO_TRAIN.enterDurationMs / 1000}s`,
            '--hero-train-enter-delay': `${HERO_TRAIN.enterDelayMs / 1000}s`,
            '--hero-train-enter-easing': HERO_TRAIN.enterEasing,
            '--hero-train-brake-dust-max': HERO_TRAIN.brakeDustMaxOpacity,
            '--hero-train-brake-dust-duration': `${HERO_TRAIN.brakeDustDurationMs / 1000}s`,
          } as CSSProperties
        }
      >
        <div
          className={styles.brakeDust}
          data-hero-train-brake-dust
          aria-hidden="true"
        />
        <div className={styles.body} data-hero-train>
          <Image
            src={asset.webp}
            alt=""
            width={HERO_TRAIN.width}
            height={HERO_TRAIN.height}
            priority
            quality={100}
            unoptimized
            draggable={false}
            sizes="(max-width: 767px) 96vw, (max-width: 1023px) 72vw, 52vw"
            className={styles.image}
          />
        </div>
      </div>
    </HeroLayerShell>
  );
});
