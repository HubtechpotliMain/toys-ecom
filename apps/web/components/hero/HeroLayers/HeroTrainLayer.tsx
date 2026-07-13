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
import { HERO_DESKTOP_BG_ASPECT, HERO_TRAIN } from '@/components/hero/HeroLayers/hero-train.constants';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { HERO_TIMELINE } from '@/components/hero/motion/HeroTimeline';
import styles from '@/components/hero/HeroLayers/hero-train-layer.module.css';
import { cn } from '@/lib/utils';

/**
 * Cinematic train — premium Shinkansen-class arrival.
 * • enter always runs (desktop was broken by reduced-motion)
 * • Parallax: sets data-hero-train-state on [data-hero-root] so the
 *   background can counter-shift 1–2px for cinematic depth.
 */
export const HeroTrainLayer = memo(function HeroTrainLayer() {
  const [enter, setEnter] = useState(false);
  const [parked, setParked] = useState(false);
  const [doorOpen, setDoorOpen] = useState(false);

  // Ref to hero root — set once on mount to avoid repeated querySelector calls
  const heroRootRef = useRef<Element | null>(null);

  useEffect(() => {
    heroRootRef.current = document.querySelector('[data-hero-root]');
  }, []);

  useEffect(() => {
    let alive = true;
    let failsafeId: ReturnType<typeof setTimeout> | undefined;
    let doorId: ReturnType<typeof setTimeout> | undefined;

    const start = () => {
      if (!alive) return;

      setEnter(true);

      // Tell the background layer the train is moving (parallax trigger)
      heroRootRef.current?.setAttribute('data-hero-train-state', 'entering');

      failsafeId = setTimeout(() => {
        if (!alive) return;
        setParked(true);
        // Parallax ends — train has stopped
        heroRootRef.current?.setAttribute('data-hero-train-state', 'parked');
      }, HERO_TIMELINE.trainStop - HERO_TIMELINE.trainEnter + 200);

      doorId = setTimeout(() => {
        if (alive) setDoorOpen(true);
      }, HERO_TIMELINE.doorOpen - HERO_TIMELINE.trainEnter);
    };

    // Start after paint so CSS animation always begins from frame 0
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

  const onArriveEnd = useCallback((event: AnimationEvent<HTMLDivElement>) => {
    if (event.animationName.includes('hero-train-arrive')) {
      setParked(true);
      heroRootRef.current?.setAttribute('data-hero-train-state', 'parked');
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
            sizes="(max-width: 767px) 96vw, (max-width: 1023px) 85vw, 72vw"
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
            sizes="(max-width: 767px) 96vw, (max-width: 1023px) 85vw, 72vw"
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
