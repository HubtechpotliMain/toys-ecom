'use client';

import { memo, type CSSProperties } from 'react';
import Image from 'next/image';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_TRAIN } from '@/components/hero/HeroLayers/hero-train.constants';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import styles from '@/components/hero/HeroLayers/hero-train-layer.module.css';

/**
 * Static cinematic train on the platform (Milestone 4.2).
 * Milestone 1: starts fully off-screen to the right via translateX only.
 * Door swap / arrival animation deferred to later milestones.
 */
export const HeroTrainLayer = memo(function HeroTrainLayer() {
  /** Future milestone: flip to true to show open-door art without layout shift. */
  const isDoorOpen = false;
  const asset = isDoorOpen ? HERO_TRAIN.open : HERO_TRAIN.closed;

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.train} layer="train">
      <div
        className={styles.stack}
        data-hero-train-stack
        aria-hidden="true"
        style={
          {
            '--hero-train-mobile-width': HERO_TRAIN.mobileWidth,
            '--hero-train-tablet-width': HERO_TRAIN.tabletWidth,
            '--hero-train-desktop-width': HERO_TRAIN.desktopWidth,
            '--hero-train-mobile-bottom': HERO_TRAIN.mobileBottom,
            '--hero-train-tablet-bottom': HERO_TRAIN.tabletBottom,
            '--hero-train-desktop-bottom': HERO_TRAIN.desktopBottom,
            '--hero-train-mobile-left': HERO_TRAIN.mobileLeft,
            '--hero-train-tablet-left': HERO_TRAIN.tabletLeft,
            '--hero-train-desktop-right': HERO_TRAIN.desktopRight,
            '--hero-train-tablet-right': HERO_TRAIN.tabletRight,
            '--hero-train-x': HERO_TRAIN.offscreenTranslateX,
          } as CSSProperties
        }
      >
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
            sizes="(max-width: 767px) 130vw, (max-width: 1023px) 74vw, 55vw"
            className={styles.image}
          />
        </div>
      </div>
    </HeroLayerShell>
  );
});
