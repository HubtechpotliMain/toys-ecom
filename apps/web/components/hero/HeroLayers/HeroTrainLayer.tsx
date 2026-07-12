'use client';

import {
  memo,
  useCallback,
  useEffect,
  useState,
  type AnimationEvent,
  type CSSProperties,
} from 'react';
import Image from 'next/image';
import { useReducedMotion } from 'framer-motion';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_TRAIN } from '@/components/hero/HeroLayers/hero-train.constants';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { HERO_TIMELINE } from '@/components/hero/motion/HeroTimeline';
import styles from '@/components/hero/HeroLayers/hero-train-layer.module.css';
import { cn } from '@/lib/utils';

/**
 * Cinematic train — timeline enter @ 2.0s, stop @ 4.5s, dust @ 4.6s, door @ 5.0s.
 */
export const HeroTrainLayer = memo(function HeroTrainLayer() {
  const reducedMotion = useReducedMotion() === true;
  const [enter, setEnter] = useState(false);
  const [parked, setParked] = useState(false);
  const [doorOpen, setDoorOpen] = useState(false);

  useEffect(() => {
    if (reducedMotion) {
      setEnter(true);
      setParked(true);
      setDoorOpen(true);
      return;
    }

    let alive = true;
    let failsafeId: ReturnType<typeof setTimeout> | undefined;
    let doorId: ReturnType<typeof setTimeout> | undefined;

    const start = () => {
      if (!alive) return;
      setEnter(true);
      failsafeId = setTimeout(() => {
        if (alive) setParked(true);
      }, HERO_TIMELINE.trainStop + 200);
      doorId = setTimeout(() => {
        if (alive) setDoorOpen(true);
      }, HERO_TRAIN.doorOpenAtMs);
    };

    const id = requestAnimationFrame(() => {
      requestAnimationFrame(start);
    });

    return () => {
      alive = false;
      cancelAnimationFrame(id);
      if (failsafeId !== undefined) clearTimeout(failsafeId);
      if (doorId !== undefined) clearTimeout(doorId);
    };
  }, [reducedMotion]);

  const onArriveEnd = useCallback((event: AnimationEvent<HTMLDivElement>) => {
    if (event.animationName.includes('hero-train-arrive')) {
      setParked(true);
    }
  }, []);

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.train} layer="train">
      <div
        className={cn(styles.stack, enter && styles.enter, parked && styles.parked)}
        data-hero-train-stack
        data-hero-train-enter={enter ? 'true' : 'false'}
        data-hero-train-parked={parked ? 'true' : 'false'}
        data-hero-train-door={doorOpen ? 'open' : 'closed'}
        aria-hidden="true"
        onAnimationEnd={onArriveEnd}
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
            '--hero-train-brake-dust-max': HERO_TRAIN.brakeDustMaxOpacity,
            '--hero-train-brake-dust-delay': `${HERO_TRAIN.brakeDustDelayMs / 1000}s`,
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
            src={HERO_TRAIN.closed.webp}
            alt=""
            width={HERO_TRAIN.width}
            height={HERO_TRAIN.height}
            priority
            quality={100}
            unoptimized
            draggable={false}
            sizes="(max-width: 767px) 95vw, (max-width: 1023px) 72vw, 55vw"
            className={cn(styles.imageLayer, doorOpen && styles.imageHidden)}
            data-hero-train-asset="closed"
          />
          <Image
            src={HERO_TRAIN.open.webp}
            alt=""
            width={HERO_TRAIN.width}
            height={HERO_TRAIN.height}
            priority
            quality={100}
            unoptimized
            draggable={false}
            sizes="(max-width: 767px) 95vw, (max-width: 1023px) 72vw, 55vw"
            className={cn(
              styles.imageLayer,
              styles.imageLayerAbs,
              !doorOpen && styles.imageHidden,
            )}
            data-hero-train-asset="open"
          />
        </div>
      </div>
    </HeroLayerShell>
  );
});
