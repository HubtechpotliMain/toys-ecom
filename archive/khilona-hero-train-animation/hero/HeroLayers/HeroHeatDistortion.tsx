'use client';

import { memo, useEffect, useRef } from 'react';
import { TRAIN_EFFECTS_CONFIG } from '@/components/hero/HeroLayers/hero-train-effects.constants';
import styles from '@/components/hero/HeroLayers/hero-heat-distortion.module.css';

/**
 * Milestone 7 — Effect 5: Heat Distortion
 *
 * An SVG feTurbulence + feDisplacementMap filter applied to a thin strip
 * at the engine underside. Almost invisible — the user "feels" the heat
 * shimmer rather than consciously seeing it.
 *
 * Implementation:
 *   - Hidden SVG in the DOM defines the filter once (no paint overhead)
 *   - A positioned <div> references the filter via CSS
 *   - Opacity is animated via CSS keyframes timed to trainStop
 *   - feTurbulence baseFrequency animates via SVG SMIL for organic shimmer
 *
 * The component cleans up automatically via the CSS animation duration.
 * No JS timer needed — pure CSS/SVG-driven.
 *
 * z-index: sits inside HeroTrainLayer's stack (z=6) at z-index 3,
 * positioned above brake dust (z=1) and train body (z=2).
 * Does NOT use HeroLayerShell — it is embedded within the train stack
 * via the parent train layer's DOM. Instead, this is rendered as a
 * standalone component that Hero.tsx positions absolutely.
 */
export const HeroHeatDistortion = memo(function HeroHeatDistortion() {
  const overlayRef = useRef<HTMLDivElement>(null);
  const cfg = TRAIN_EFFECTS_CONFIG.heatDistortion;

  useEffect(() => {
    // Respect prefers-reduced-motion
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const el = overlayRef.current;
    if (!el) return;

    // Activate distortion at the right time after mount
    const activeClass = String(styles.active ?? '');
    const id = setTimeout(() => {
      if (activeClass) el.classList.add(activeClass);
    }, cfg.startMs);

    return () => {
      clearTimeout(id);
      if (activeClass) el.classList.remove(activeClass);
    };
  }, [cfg.startMs]);

  return (
    <>
      {/* SVG filter definition — zero visual footprint */}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        focusable="false"
        style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
      >
        <defs>
          <filter
            id="hero-heat-distortion"
            x="-10%"
            y="-10%"
            width="120%"
            height="120%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency={cfg.baseFrequency}
              numOctaves={2}
              seed={42}
              result="noise"
            >
              {/* Animate base frequency for living organic shimmer */}
              <animate
                attributeName="baseFrequency"
                values={`${cfg.baseFrequency};${cfg.baseFrequency * 1.4};${cfg.baseFrequency}`}
                dur="3.2s"
                repeatCount="indefinite"
              />
              <animate
                attributeName="seed"
                values="42;87;134;42"
                dur="4.7s"
                repeatCount="indefinite"
              />
            </feTurbulence>
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale={cfg.scale}
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      {/*
       * Heat distortion overlay — thin strip at engine underside.
       * Positioned in the lower-center of the hero section where
       * the locomotive engine sits.
       * filter: url(#hero-heat-distortion) applied via CSS.
       */}
      <div
        ref={overlayRef}
        className={styles.heatOverlay}
        aria-hidden="true"
        data-hero-heat-distortion
        style={{
          '--heat-duration': `${cfg.durationMs}ms`,
          '--heat-max-opacity': cfg.maxOpacity,
        } as React.CSSProperties}
      />
    </>
  );
});
