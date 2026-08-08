'use client';

import { memo, useRef, useEffect } from 'react';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { useTrainEffects } from '@/components/hero/hooks/useTrainEffects';
import styles from '@/components/hero/HeroLayers/train-effects-layer.module.css';

/**
 * Milestone 7 — Train Environmental Effects Canvas Layer
 *
 * Renders a full-section canvas that hosts all five cinematic particle effects:
 *   1. Brake dust (light brown, near wheels, as train slows)
 *   2. Brake mist (metallic gray, upward drift, at stop)
 *   3. Engine steam (white wisps from underside, one-shot)
 *   4. Tiny wheel dust (microscopic rail-contact particles)
 *   5. Heat distortion handled separately in HeroHeatDistortion
 *
 * z-index: trainEffects (7) — above train (6), below content (10).
 * Particle engine runs outside React render loop — zero state writes per frame.
 * Returns null during SSR (canvas not available server-side).
 */
export const TrainEffectsLayer = memo(function TrainEffectsLayer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Mount canvas hook — runs entirely in imperative RAF loop
  useTrainEffects(canvasRef);

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.trainEffects} layer="trainEffects">
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        aria-hidden="true"
        data-hero-train-effects
      />
    </HeroLayerShell>
  );
});
