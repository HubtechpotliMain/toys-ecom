'use client';

import { memo } from 'react';
import Image from 'next/image';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import {
  HERO_TRAIN_HEIGHT,
  HERO_TRAIN_PATHS,
  HERO_TRAIN_WIDTH,
} from '@/components/hero/HeroLayers/hero-train.constants';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import styles from '@/components/hero/HeroLayers/hero-train-layer.module.css';

/**
 * Static train on the platform (Milestone 4.2).
 * Placement / scale only — arrival animation deferred to later milestones.
 */
export const HeroTrainLayer = memo(function HeroTrainLayer() {
  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.train} layer="train">
      <div className={styles.stack} data-hero-train-stack aria-hidden="true">
        <div className={styles.body} data-hero-train>
          <Image
            src={HERO_TRAIN_PATHS.default.webp}
            alt=""
            width={HERO_TRAIN_WIDTH}
            height={HERO_TRAIN_HEIGHT}
            priority
            quality={100}
            unoptimized
            draggable={false}
            sizes="(max-width: 767px) 52vw, (max-width: 1023px) 48vw, 26vw"
            className={styles.image}
          />
        </div>
      </div>
    </HeroLayerShell>
  );
});
