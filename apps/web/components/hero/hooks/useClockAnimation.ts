'use client';

import { useEffect, type RefObject } from 'react';
import { HERO_CLOCK_CONFIG } from '@/components/hero/HeroLayers/hero-clock.constants';

// Sharp mechanical deceleration
function easeOutCirc(t: number): number {
  return Math.sqrt(1 - Math.pow(t - 1, 2));
}

/**
 * useClockAnimation
 *
 * Drives the station clock hands using requestAnimationFrame to update CSS variables.
 * - Syncs to the real system time for realism.
 * - Applies a mechanical "tick" to the second hand exactly once per second.
 * - Minute and hour hands move smoothly based on elapsed time.
 * - Pauses cleanly when tab is hidden or reduced motion is enabled.
 */
export function useClockAnimation(clockRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = clockRef.current;
    if (!el) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Just set a static time (e.g., 10:10 is classic for clocks)
      el.style.setProperty('--h-rot', '305deg');
      el.style.setProperty('--m-rot', '60deg');
      el.style.setProperty('--s-rot', '0deg');
      return;
    }

    let rafId = 0;
    let paused = false;
    const { tickDurationMs } = HERO_CLOCK_CONFIG.animation;

    const tick = () => {
      if (paused) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const now = new Date();
      const ms = now.getMilliseconds();
      const s = now.getSeconds();
      const m = now.getMinutes();
      const h = now.getHours() % 12;

      // Mechanical tick logic: 
      // Hand animates from the previous second (s - 1) to the current second (s)
      // during the first `tickDurationMs` of the current second.
      const tickProgress = Math.min(ms / tickDurationMs, 1.0);
      const ease = easeOutCirc(tickProgress);
      
      const sRot = (s - 1 + ease) * 6; // 360 / 60 = 6 deg per second
      
      // Minute and hour hands move smoothly (imperceptible continuous movement)
      const mRot = (m + s / 60 + ms / 60000) * 6;
      const hRot = (h + m / 60 + s / 3600) * 30; // 360 / 12 = 30 deg per hour

      el.style.setProperty('--s-rot', `${sRot}deg`);
      el.style.setProperty('--m-rot', `${mRot}deg`);
      el.style.setProperty('--h-rot', `${hRot}deg`);

      rafId = requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      paused = document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [clockRef]);
}
