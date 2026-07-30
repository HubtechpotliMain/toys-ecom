'use client';

import {
  memo,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import Image from 'next/image';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { TrainInterior } from '@/components/hero/HeroLayers/TrainInterior';
import { HERO_DESKTOP_BG_ASPECT, HERO_TRAIN } from '@/components/hero/HeroLayers/hero-train.constants';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { HERO_TIMELINE } from '@/components/hero/motion/HeroTimeline';
import styles from '@/components/hero/HeroLayers/hero-train-layer.module.css';
import { cn } from '@/lib/utils';
import { motion, useTransform } from 'framer-motion';
import { useTrainDeparture } from '@/components/hero/hooks/useTrainDeparture';
import { TrainDepartureEffects } from '@/components/hero/HeroLayers/TrainDepartureEffects';
import { useHeroTimeline } from '@/components/hero/hooks/useHeroTimeline';
import { useTrainArrival } from '@/components/banners/TrainArrivalContext';

type TrainState =
  | 'loading'
  | 'ready'
  | 'entering'
  | 'stopped'
  | 'idle'
  | 'departing';

/**
 * Cinematic train — Framer-driven right→left arrival on all breakpoints.
 * CSS owns layout (width/bottom/right); Framer owns translate X so arrival
 * cannot be swallowed by motion/CSS transform conflicts.
 */
export const HeroTrainLayer = memo(function HeroTrainLayer() {
  const { elapsed, active, reducedMotion } = useHeroTimeline();
  const { markParked } = useTrainArrival();
  const [openDecoded, setOpenDecoded] = useState(false);
  const heroRootRef = useRef<Element | null>(null);

  useEffect(() => {
    heroRootRef.current = document.querySelector('[data-hero-root]');
  }, []);

  useEffect(() => {
    let alive = true;
    const img = new window.Image();
    img.src = HERO_TRAIN.open.webp;

    const onReady = () => {
      if (alive) setOpenDecoded(true);
    };

    if (typeof img.decode === 'function') {
      img.decode().then(onReady).catch(onReady);
    } else if (img.complete) {
      onReady();
    } else {
      img.onload = onReady;
      img.onerror = onReady;
    }

    return () => {
      alive = false;
    };
  }, []);

  let state: TrainState = 'loading';
  if (!active) {
    state = 'loading';
  } else if (reducedMotion) {
    state = 'idle';
  } else if (elapsed < HERO_TIMELINE.trainEnter) {
    state = 'ready';
  } else if (elapsed < HERO_TIMELINE.trainStop) {
    state = 'entering';
  } else if (elapsed < HERO_TIMELINE.doorOpen) {
    state = 'stopped';
  } else {
    state = openDecoded ? 'idle' : 'stopped';
  }

  const isParkedState = state === 'stopped' || state === 'idle';
  const { departureProgress, hasStartedDeparting } = useTrainDeparture(isParkedState);

  if (active && hasStartedDeparting) {
    state = 'departing';
  }

  const trainTransformX = useTransform(
    departureProgress,
    [HERO_TRAIN.departureStartPx, HERO_TRAIN.departureStartPx + HERO_TRAIN.departureDistancePx],
    ['0%', HERO_TRAIN.departureExitPercent],
  );

  useEffect(() => {
    if (!heroRootRef.current) return;
    if (state === 'entering') {
      heroRootRef.current.setAttribute('data-hero-train-state', 'entering');
    } else if (state === 'stopped' || state === 'idle') {
      heroRootRef.current.setAttribute('data-hero-train-state', 'parked');
      markParked();
    } else if (state === 'departing') {
      heroRootRef.current.setAttribute('data-hero-train-state', 'departing');
    } else {
      heroRootRef.current.removeAttribute('data-hero-train-state');
    }
  }, [state, markParked]);

  const enter = state === 'entering';
  const parked = state === 'stopped' || state === 'idle';
  const departing = state === 'departing';
  const isDoorVisiblyOpen = state === 'idle';

  const enterDurationSec = HERO_TRAIN.enterDurationMs / 1000;

  /** Framer owns X for ready/enter/park; departure uses the scroll MotionValue. */
  const arrivalX =
    state === 'loading' || state === 'ready'
      ? '105%'
      : state === 'entering' || parked
        ? '0%'
        : undefined;

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.train} layer="train">
      <motion.div
        className={cn(
          styles.stack,
          enter && styles.enter,
          parked && styles.parked,
          departing && styles.departing,
        )}
        data-hero-train-stack
        data-hero-train-enter={enter ? 'true' : 'false'}
        data-hero-train-parked={parked ? 'true' : 'false'}
        data-hero-train-door={isDoorVisiblyOpen ? 'open' : 'closed'}
        aria-hidden="true"
        initial={false}
        animate={
          departing
            ? undefined
            : {
                x: arrivalX,
                filter: enter ? 'blur(0.55px)' : 'blur(0px)',
              }
        }
        transition={
          reducedMotion || state === 'loading'
            ? { duration: 0 }
            : enter
              ? {
                  x: {
                    duration: enterDurationSec,
                    ease: [0.22, 1, 0.36, 1],
                  },
                  filter: { duration: 0.6, ease: 'easeOut' },
                }
              : {
                  x: { duration: 0 },
                  filter: { duration: 0.4, ease: 'easeOut' },
                }
        }
        style={
          {
            '--hero-train-mobile-width': HERO_TRAIN.mobileWidth,
            '--hero-train-tablet-width': HERO_TRAIN.tabletWidth,
            '--hero-train-desktop-width': HERO_TRAIN.desktopWidth,
            '--hero-train-mobile-bottom': HERO_TRAIN.mobileBottom,
            '--hero-train-tablet-bottom': HERO_TRAIN.tabletBottom,
            '--hero-train-mobile-extra-drop': `${HERO_TRAIN.mobileExtraDropPx}px`,
            '--hero-train-tablet-extra-drop': `${HERO_TRAIN.tabletExtraDropPx}px`,
            '--hero-bg-aspect': String(HERO_DESKTOP_BG_ASPECT),
            '--hero-first-rail': String(HERO_TRAIN.desktopFirstRailFromBottom),
            '--hero-wheel-nudge': String(HERO_TRAIN.desktopWheelNudge),
            '--hero-train-brake-dust-max': HERO_TRAIN.brakeDustMaxOpacity,
            '--hero-train-brake-dust-delay': `${HERO_TRAIN.brakeDustDelayMs / 1000}s`,
            '--hero-train-brake-dust-duration': `${HERO_TRAIN.brakeDustDurationMs / 1000}s`,
            ...(departing ? { x: trainTransformX } : {}),
          } as CSSProperties & { x?: unknown }
        }
      >
        <TrainDepartureEffects
          departureProgress={departureProgress}
          hasStartedDeparting={hasStartedDeparting}
        />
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
            sizes="(max-width: 767px) 90vw, (max-width: 1023px) 68vw, 58vw"
            className={cn(styles.imageLayer, isDoorVisiblyOpen && styles.imageHidden)}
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
            sizes="(max-width: 767px) 90vw, (max-width: 1023px) 68vw, 58vw"
            className={cn(
              styles.imageLayer,
              styles.imageLayerAbs,
              !isDoorVisiblyOpen && styles.imageHidden,
            )}
            data-hero-train-asset="open"
          />
          <TrainInterior doorOpen={isDoorVisiblyOpen} />
        </div>
      </motion.div>
    </HeroLayerShell>
  );
});
