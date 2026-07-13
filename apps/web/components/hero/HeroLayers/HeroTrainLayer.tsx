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

type TrainState =
  | 'loading'       // SSR / pre-hydration
  | 'ready'         // background loaded, train off-screen
  | 'entering'      // train entering (sliding in)
  | 'stopped'       // train stopped at station, doors closed
  | 'idle'          // train parked, doors open
  | 'departing';    // train departing on scroll

/**
 * Cinematic train — premium Shinkansen-class arrival.
 * 
 * Synchronized with useHeroTimeline to provide a single source of truth.
 * Fixes hydration flashes and ensures consistency across all device sizes.
 */
export const HeroTrainLayer = memo(function HeroTrainLayer() {
  const { elapsed, active, reducedMotion } = useHeroTimeline();
  const [openDecoded, setOpenDecoded] = useState(false);
  const heroRootRef = useRef<Element | null>(null);

  // Capture [data-hero-root] once on mount
  useEffect(() => {
    heroRootRef.current = document.querySelector('[data-hero-root]');
  }, []);

  // Preload and decode the open-door image on mount
  useEffect(() => {
    let alive = true;
    const img = new window.Image();
    img.src = HERO_TRAIN.open.webp;

    const onReady = () => {
      if (alive) {
        setOpenDecoded(true);
      }
    };

    if (typeof img.decode === 'function') {
      img.decode().then(onReady).catch(onReady);
    } else {
      if (img.complete) {
        onReady();
      } else {
        img.onload = onReady;
        img.onerror = onReady;
      }
    }

    return () => {
      alive = false;
    };
  }, []);

  // Determine the train state machine value
  let state: TrainState = 'loading';
  if (!active) {
    state = 'loading';
  } else if (reducedMotion) {
    state = 'idle';
  } else {
    // If not reduced motion, we check timeline timers
    if (elapsed < HERO_TIMELINE.trainEnter) {
      state = 'ready';
    } else if (elapsed < HERO_TIMELINE.trainStop) {
      state = 'entering';
    } else if (elapsed < HERO_TIMELINE.doorOpen) {
      state = 'stopped';
    } else {
      state = openDecoded ? 'idle' : 'stopped';
    }
  }

  // Driven by scroll progress once parked
  const isParkedState = state === 'stopped' || state === 'idle';
  const { departureProgress, hasStartedDeparting } = useTrainDeparture(isParkedState);

  // If the user has started scrolling down, transition immediately to departing state
  if (active && hasStartedDeparting) {
    state = 'departing';
  }

  // Soft departure — long scroll range so touch / small scrolls don't rocket the train
  const trainTransformX = useTransform(
    departureProgress,
    [HERO_TRAIN.departureStartPx, HERO_TRAIN.departureStartPx + HERO_TRAIN.departureDistancePx],
    ['0%', HERO_TRAIN.departureExitPercent],
  );

  // Sync state changes with the root dataset attribute for background parallax
  useEffect(() => {
    if (!heroRootRef.current) return;
    if (state === 'entering') {
      heroRootRef.current.setAttribute('data-hero-train-state', 'entering');
    } else if (state === 'stopped' || state === 'idle') {
      heroRootRef.current.setAttribute('data-hero-train-state', 'parked');
    } else if (state === 'departing') {
      heroRootRef.current.setAttribute('data-hero-train-state', 'departing');
    } else {
      heroRootRef.current.removeAttribute('data-hero-train-state');
    }
  }, [state]);

  const enter = state === 'entering';
  const parked = state === 'stopped' || state === 'idle';
  const departing = state === 'departing';
  const isDoorVisiblyOpen = state === 'idle';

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
            '--hero-train-enter-duration': `${HERO_TRAIN.enterDurationMs / 1000}s`,
            '--hero-train-enter-delay': `${HERO_TRAIN.enterDelayMs / 1000}s`,
            '--hero-train-easing': HERO_TRAIN.enterEasing,
            // Arrive/park stay CSS-owned; Framer only drives X while departing.
            x: departing ? trainTransformX : undefined,
          } as CSSProperties & { x: unknown }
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
          {/*
           * Closed-door image — visible by default.
           * Hidden ONLY after open-door image is decoded and ready.
           * visibility:hidden keeps layout stable (space preserved).
           */}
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
          {/*
           * Open-door image — absolutely positioned over closed image.
           * Preloaded and decoded via image.decode() before swap is allowed.
           * Intrinsic size matches closed image (1435×254) → zero shift.
           */}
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
