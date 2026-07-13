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
  curveAmplitude: number; // vh
};

function random(min: number, max: number) {
  return Math.random() * (max - min) + min;
}

/**
 * useAmbientBirds
 *
 * Imperative RAF engine for ambient birds. Zero React re-renders.
 * Manages spawning flocks, calculating curved flight paths across the sky,
 * and manipulating DOM transforms and opacity directly.
 */
export function useAmbientBirds(birdsRef: RefObject<(HTMLDivElement | null)[]>) {
  const stateRef = useRef<BirdState[]>([]);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const currentBirds = birdsRef.current || [];

    // Initialize state
    if (stateRef.current.length !== currentBirds.length) {
      stateRef.current = currentBirds.map(() => ({
        active: false,
        startTime: 0,
        duration: 0,
        startX: 0,
        endX: 0,
        startY: 0,
        endY: 0,
        scale: 1,
        flip: 1,
        curveAmplitude: 0,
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
      const startX = flip === 1 ? -15 : 115;
      const endX = flip === 1 ? 115 : -15;

      // Base flight parameters for the flock
      const baseDuration = random(flightDurationMin, flightDurationMax);
      const baseY = random(skyZoneTop * 100, skyZoneBottom * 100);
      
      // Increased base scale (0.65 to 1.25) to make them even larger and more visible
      const baseScale = random(0.65, 1.25);

      let spawned = 0;

      for (let i = 0; i < state.length && spawned < numToSpawn; i++) {
        const s = state[i];
        if (s && !s.active) {
          state[i] = {
            active: true,
            startTime: now + random(0, 1800), // staggered spawn for realism
            duration: baseDuration + random(-3000, 3000),
            startX,
            endX,
            // Cluster Y positions slightly
            startY: baseY + random(-1.5, 1.5),
            endY: baseY + random(-verticalWanderMax * 100, verticalWanderMax * 100),
            scale: baseScale * random(0.85, 1.15),
            flip,
            // Curved path offset: gentle arching path (up to 3.5vh curved displacement)
            curveAmplitude: random(-3.5, 3.5),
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

      const birdsList = birdsRef.current || [];

      for (let i = 0; i < state.length; i++) {
        const s = state[i];
        if (!s || !s.active) continue;

        const el = birdsList[i];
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
        // Curve: Linear interpolation + sine wave curve for natural flight trajectory
        const currentY = s.startY + (s.endY - s.startY) * progress + Math.sin(progress * Math.PI) * s.curveAmplitude;

        // Fade in (first 10%) and fade out (last 10%)
        // Slightly higher maximum opacity (0.55) to be visible but still soft silhouette
        let opacity = 0.55; 
        if (progress < 0.1) {
          opacity = 0.55 * (progress / 0.1);
        } else if (progress > 0.9) {
          opacity = 0.55 * ((1.0 - progress) / 0.1);
        }

        // Apply transforms. 
        // We use translate(-50%, -50%) to offset the container's center so scaling is symmetric.
        el.style.transform = `translate3d(${currentX}vw, ${currentY}vh, 0) translate(-50%, -50%) scaleX(${s.flip * s.scale}) scaleY(${s.scale})`;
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
  }, [birdsRef]);
}
