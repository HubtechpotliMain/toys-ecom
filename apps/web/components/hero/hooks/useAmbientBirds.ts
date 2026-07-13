'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { AMBIENT_BIRDS_CONFIG } from '@/components/hero/HeroLayers/ambient-birds.constants';

type BirdState = {
  active: boolean;
  startTime: number;
  duration: number;
  startX: number; // vw
  endX: number; // vw
  startY: number; // vh
  endY: number; // vh
  scale: number;
  flip: number; // 1 (left to right) or -1 (right to left)
};

function random(min: number, max: number) {
  return Math.random() * (max - min) + min;
}

/**
 * useAmbientBirds
 *
 * Imperative RAF engine for ambient birds. Zero React re-renders.
 * Manages spawning flocks, calculating flight paths across the sky,
 * and manipulating DOM transforms and opacity directly.
 */
export function useAmbientBirds(birdRefs: RefObject<HTMLDivElement | null>[]) {
  const stateRef = useRef<BirdState[]>([]);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    // Initialize state
    if (stateRef.current.length !== birdRefs.length) {
      stateRef.current = birdRefs.map(() => ({
        active: false,
        startTime: 0,
        duration: 0,
        startX: 0,
        endX: 0,
        startY: 0,
        endY: 0,
        scale: 1,
        flip: 1,
      }));
    }

    const state = stateRef.current;
    let rafId = 0;
    let paused = false;
    let nextSpawnTime = performance.now() + random(1000, 3000); // Initial spawn soon

    const spawnFlock = (now: number) => {
      const { 
        birdsPerFlockMin, birdsPerFlockMax, 
        flightDurationMin, flightDurationMax,
        skyZoneTop, skyZoneBottom,
        verticalWanderMax 
      } = AMBIENT_BIRDS_CONFIG;

      const numToSpawn = Math.floor(random(birdsPerFlockMin, birdsPerFlockMax + 1));
      
      // Determine direction for the whole flock
      const flip = Math.random() > 0.5 ? -1 : 1; 
      const startX = flip === 1 ? -10 : 110;
      const endX = flip === 1 ? 110 : -10;

      // Base flight parameters for the flock
      const baseDuration = random(flightDurationMin, flightDurationMax);
      const baseY = random(skyZoneTop * 100, skyZoneBottom * 100);
      const baseScale = random(0.2, 0.45); // small, silhouette scale

      let spawned = 0;

      for (let i = 0; i < state.length && spawned < numToSpawn; i++) {
        const s = state[i];
        if (s && !s.active) {
          state[i] = {
            active: true,
            startTime: now + random(0, 1500), // slight stagger
            duration: baseDuration + random(-2000, 2000),
            startX,
            endX,
            // Cluster Y positions slightly
            startY: baseY + random(-2, 2),
            endY: baseY + random(-verticalWanderMax * 100, verticalWanderMax * 100),
            scale: baseScale * random(0.8, 1.2),
            flip,
          };
          spawned++;
        }
      }

      // Schedule next spawn
      nextSpawnTime = now + random(AMBIENT_BIRDS_CONFIG.spawnIntervalMin, AMBIENT_BIRDS_CONFIG.spawnIntervalMax);
    };

    const tick = (now: number) => {
      if (paused) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (now >= nextSpawnTime) {
        spawnFlock(now);
      }

      for (let i = 0; i < state.length; i++) {
        const s = state[i];
        if (!s || !s.active) continue;

        const el = birdRefs[i]?.current;
        if (!el) continue;

        if (now < s.startTime) {
          el.style.opacity = '0';
          continue;
        }

        const elapsed = now - s.startTime;
        const progress = Math.min(elapsed / s.duration, 1.0);

        if (progress >= 1.0) {
          s.active = false;
          el.style.opacity = '0';
          continue;
        }

        // Linear interpolation for position
        const currentX = s.startX + (s.endX - s.startX) * progress;
        const currentY = s.startY + (s.endY - s.startY) * progress;

        // Fade in (first 10%) and fade out (last 10%)
        let opacity = 0.4; // max opacity (low, subtle silhouette)
        if (progress < 0.1) {
          opacity = 0.4 * (progress / 0.1);
        } else if (progress > 0.9) {
          opacity = 0.4 * ((1.0 - progress) / 0.1);
        }

        // Apply transforms. 
        // We use scaleX for direction (-1 or 1), and a base scale for depth.
        el.style.transform = `translate3d(${currentX}vw, ${currentY}vh, 0) scaleX(${s.flip * s.scale}) scaleY(${s.scale})`;
        el.style.opacity = opacity.toFixed(3);
      }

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
  }, [birdRefs]);
}
