'use client';

import { memo } from 'react';
import Image from 'next/image';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HeroTrainContactHaze } from '@/components/hero/HeroLayers/HeroTrainContactHaze';
import { HeroTrainShadow } from '@/components/hero/HeroLayers/HeroTrainShadow';
import {
  HERO_TRAIN_HEIGHT,
  HERO_TRAIN_PATHS,
  HERO_TRAIN_WIDTH,
} from '@/components/hero/HeroLayers/hero-train.constants';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import styles from '@/components/hero/HeroLayers/hero-train-layer.module.css';

/**
 * Static train composition on the platform (Task 4.2 / 4.2.1).
 * Shadow → contact haze → train — animation deferred to later milestones.
 */
export const HeroTrainLayer = memo(function HeroTrainLayer() {
  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.train} layer="train">
      <div className={styles.stack} data-hero-train-stack aria-hidden="true">
        <HeroTrainShadow />
        <HeroTrainContactHaze />
        <div className={styles.body} data-hero-train>
          <picture className={styles.picture}>
            <source srcSet={HERO_TRAIN_PATHS.webp} type="image/webp" />
            <Image
              src={HERO_TRAIN_PATHS.png}
              alt=""
              width={HERO_TRAIN_WIDTH}
              height={HERO_TRAIN_HEIGHT}
              loading="lazy"
              priority={false}
              draggable={false}
              sizes="(max-width: 767px) 44vw, (max-width: 1023px) 42vw, 30vw"
              className={styles.image}
            />
          </picture>
        </div>
      </div>
    </HeroLayerShell>
  );
});
