'use client';

import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type AnimationEvent,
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
import { motion, useTransform, useReducedMotion } from 'framer-motion';
import { useTrainDeparture } from '@/components/hero/hooks/useTrainDeparture';
import { TrainDepartureEffects } from '@/components/hero/HeroLayers/TrainDepartureEffects';

/**
 * Cinematic train — premium Shinkansen-class arrival.
 *
 * Timer arithmetic:
 *   start() fires ~2 rAF frames after mount (≈ t=0 for our purposes).
 *   All setTimeout values therefore equal absolute HERO_TIMELINE values.
 *   (e.g. failsafe = trainStop + 200, door = doorOpen)
 *
 * Door swap:
 *   The open-door image is preloaded AND decoded via image.decode() on mount
 *   so the swap is instantaneous — zero blink, zero layout shift, zero
 *   position jump. The JS timer only triggers the swap once BOTH conditions
 *   are met: (1) correct time has elapsed AND (2) image is fully decoded.
 *
 * Parallax:
 *   Sets data-hero-train-state on [data-hero-root] so the background CSS
 *   can counter-shift 1–2px for cinematic depth during train travel.
 */
export const HeroTrainLayer = memo(function HeroTrainLayer() {
  const [enter, setEnter] = useState(false);
  const [parked, setParked] = useState(false);
  const [doorOpen, setDoorOpen] = useState(false);
  
  const { departureProgress, hasStartedDeparting } = useTrainDeparture(parked);
  const reducedMotion = useReducedMotion();

  // The train exits the screen by moving left (from 0% to -115%) between 100px and 500px of forward scroll.
  const trainTransformX = useTransform(
    departureProgress,
    [100, 500],
    ['0%', '-115%']
  );

  const isDoorVisiblyOpen = doorOpen && !hasStartedDeparting;

  // --- Refs for cross-effect communication (no stale closure, no extra renders) ---

  /** DOM reference to [data-hero-root] for parallax data-attribute writes */
  const heroRootRef = useRef<Element | null>(null);

  /**
   * Set true once the open-door image has been fetched AND decoded by GPU.
   * Written by the preload effect; read by the door timer closure.
   */
  const openDoorReadyRef = useRef(false);

  /**
   * Set true once the door timer fires.
   * Written by the animation effect; read by the preload onReady callback.
   * Ensures we swap even if image decodes after the timer fires.
   */
  const doorTimerFiredRef = useRef(false);

  // Capture [data-hero-root] once on mount
  useEffect(() => {
    heroRootRef.current = document.querySelector('[data-hero-root]');
  }, []);

  /**
   * Preload + decode the open-door image on mount.
   *
   * Using the native Image API (not next/image) so we can call .decode(),
   * which forces the browser to complete GPU texture upload before we swap.
   * The src is the same URL that Next.js Image renders, so it hits the HTTP
   * cache — no extra network request.
   *
   * Race-condition safe: if the timer fires before decode completes,
   * doorTimerFiredRef is already true and onReady swaps immediately.
   * If decode completes before the timer fires, we just set the ref and
   * the timer closure reads it when it fires.
   */
  useEffect(() => {
    let alive = true;

    const img = new window.Image();
    img.src = HERO_TRAIN.open.webp;

    const onReady = () => {
      openDoorReadyRef.current = true;
      // Timer already fired while we were decoding → swap now
      if (doorTimerFiredRef.current && alive) {
        setDoorOpen(true);
      }
    };

    if (typeof img.decode === 'function') {
      // decode() resolves instantly if image is already in decoded cache
      img.decode().then(onReady).catch(onReady); // catch = still swap on error
    } else {
      // Older browser fallback
      if (img.complete) {
        onReady();
      } else {
        img.onload = onReady;
        img.onerror = onReady; // don't block swap on network error
      }
    }

    return () => {
      alive = false;
    };
  }, []);

  /**
   * Main animation effect.
   *
   * start() is called after a double-rAF so the CSS animation begins from
   * frame 0 regardless of how long mount + hydration took.
   *
   * setTimeout values = absolute HERO_TIMELINE values because start()
   * fires approximately at t=0 (mount + ~33 ms ≈ negligible).
   */
  useEffect(() => {
    let alive = true;
    let failsafeId: ReturnType<typeof setTimeout> | undefined;
    let doorId: ReturnType<typeof setTimeout> | undefined;

    const start = () => {
      if (!alive) return;

      setEnter(true);
      // Signal background to begin parallax counter-shift
      heroRootRef.current?.setAttribute('data-hero-train-state', 'entering');

      // Failsafe park: fires 200 ms after the CSS animation should have ended.
      // Primary mechanism is onArriveEnd (animationend event).
      // Value = trainStop + 200 = (trainEnter + trainDuration) + 200.
      failsafeId = setTimeout(() => {
        if (!alive) return;
        setParked(true);
        heroRootRef.current?.setAttribute('data-hero-train-state', 'parked');
      }, HERO_TIMELINE.trainStop + 200);

      // Door swap: fires at doorOpen ms from mount (= trainStop + 400 ms pause).
      // Only performs the visual swap once the image is decoded.
      doorId = setTimeout(() => {
        if (!alive) return;
        doorTimerFiredRef.current = true;
        if (openDoorReadyRef.current) {
          // Image already decoded — swap is instantaneous
          setDoorOpen(true);
        }
        // else: preload effect's onReady will call setDoorOpen when ready
      }, HERO_TIMELINE.doorOpen);
    };

    // Double-rAF guarantees CSS animation starts from frame 0
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(start);
    });

    return () => {
      alive = false;
      cancelAnimationFrame(id);
      if (failsafeId !== undefined) clearTimeout(failsafeId);
      if (doorId !== undefined) clearTimeout(doorId);
      heroRootRef.current?.removeAttribute('data-hero-train-state');
    };
  }, []);

  // Primary park trigger: CSS animationend (more precise than failsafe timer)
  const onArriveEnd = useCallback((event: AnimationEvent<HTMLDivElement>) => {
    if (event.animationName.includes('hero-train-arrive')) {
      setParked(true);
      heroRootRef.current?.setAttribute('data-hero-train-state', 'parked');
    }
  }, []);

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.train} layer="train">
      <motion.div
        className={cn(styles.stack, enter && styles.enter, parked && styles.parked)}
        data-hero-train-stack
        data-hero-train-enter={enter ? 'true' : 'false'}
        data-hero-train-parked={parked ? 'true' : 'false'}
        data-hero-train-door={isDoorVisiblyOpen ? 'open' : 'closed'}
        aria-hidden="true"
        onAnimationEnd={onArriveEnd}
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
            x: (reducedMotion || !hasStartedDeparting) ? '0%' : trainTransformX,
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
            sizes="(max-width: 767px) 96vw, (max-width: 1023px) 85vw, 72vw"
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
            sizes="(max-width: 767px) 96vw, (max-width: 1023px) 85vw, 72vw"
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
