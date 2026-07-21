'use client';

import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { HERO_TIMELINE } from '@/components/hero/motion/HeroTimeline';
import { useHasMounted } from '@/components/hero/hooks/useHasMounted';

export type HeroPhase =
  | 'boot'
  | 'clouds'
  | 'sun'
  | 'train'
  | 'dust'
  | 'doors'
  | 'toys'
  | 'cta'
  | 'scroll'
  | 'complete';

export interface HeroTimelineState {
  /** Absolute elapsed ms since choreography start (0 until mounted) */
  elapsed: number;
  currentPhase: HeroPhase;
  isReady: boolean;
  reducedMotion: boolean;
  /** Choreography has started (false during SSR / before mount) */
  active: boolean;
  showCta: boolean;
  showScroll: boolean;
  /** After-plate toys visible (painted into after background) */
  showToys: boolean;
  sunActive: boolean;
  cloudsActive: boolean;
  /**
   * After-arrival plate opacity target (0 or 1).
   * CSS transitions the actual fade over bgCrossfadeDuration.
   */
  showAfterArrival: boolean;
}

function phaseFor(elapsed: number): HeroPhase {
  if (elapsed < HERO_TIMELINE.clouds) return 'boot';
  if (elapsed < HERO_TIMELINE.sunGlow) return 'clouds';
  if (elapsed < HERO_TIMELINE.trainEnter) return 'sun';
  if (elapsed < HERO_TIMELINE.dust) return 'train';
  if (elapsed < HERO_TIMELINE.doorOpen) return 'dust';
  if (elapsed < HERO_TIMELINE.toyShowcase) return 'doors';
  if (elapsed < HERO_TIMELINE.ctaReveal + HERO_TIMELINE.ctaDuration) return 'toys';
  if (elapsed < HERO_TIMELINE.scrollIndicator) return 'cta';
  if (elapsed < HERO_TIMELINE.scrollIndicator + 500) return 'scroll';
  return 'complete';
}

/** Drives hero cinematic beats from a single mount clock. */
export function useHeroTimeline(): HeroTimelineState {
  const mounted = useHasMounted();
  const prefersReduced = useReducedMotion();
  const reducedMotion = prefersReduced === true;
  const [elapsed, setElapsed] = useState(0);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!mounted) return;

    if (reducedMotion) {
      setActive(true);
      setElapsed(HERO_TIMELINE.scrollIndicator + 1000);
      return;
    }

    setActive(true);
    const started = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const next = now - started;
      setElapsed(next);
      if (next < HERO_TIMELINE.scrollIndicator + 800) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mounted, reducedMotion]);

  const showAll = reducedMotion && active;

  return {
    elapsed,
    currentPhase: showAll ? 'complete' : phaseFor(elapsed),
    isReady: mounted,
    reducedMotion,
    active,
    showCta: showAll || elapsed >= HERO_TIMELINE.ctaReveal,
    showScroll: showAll || elapsed >= HERO_TIMELINE.scrollIndicator,
    showToys: showAll || elapsed >= HERO_TIMELINE.toyShowcase,
    sunActive: showAll || elapsed >= HERO_TIMELINE.sunGlow,
    cloudsActive: showAll || elapsed >= HERO_TIMELINE.clouds,
    showAfterArrival:
      showAll || elapsed >= HERO_TIMELINE.bgCrossfadeStart,
  };
}
