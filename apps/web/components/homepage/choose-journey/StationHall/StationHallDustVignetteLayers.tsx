'use client';

import { memo, type CSSProperties } from 'react';
import { StationHallLayerShell } from './StationHallLayerShell';
import { STATION_HALL_Z } from './station-hall-z';
import { STATION_DUST_FIELD, type StationDustSpec } from './station-hall-dust.data';
import styles from './station-hall-dust-vignette.module.css';

// ---------------------------------------------------------------------------
// Helpers — mirror Hero's AtmosphericDustLayer helpers exactly
// ---------------------------------------------------------------------------

function breakpointClass(spec: StationDustSpec): string | undefined {
  if (spec.minBreakpoint === 'tablet')  return styles.fromTablet;
  if (spec.minBreakpoint === 'desktop') return styles.fromDesktop;
  return undefined;
}

function moteStyle(spec: StationDustSpec): CSSProperties {
  const mid = (spec.opacityMin + spec.opacityMax) / 2;
  // Clamp drift values to safe ranges
  const dx = Math.max(-8, Math.min(8, spec.driftX));
  const dy = Math.max(-22, Math.min(-8, spec.driftY));

  return {
    '--sh-dust-x':     `${spec.left}%`,
    '--sh-dust-y':     `${spec.top}%`,
    '--sh-dust-size':  `${spec.size}px`,
    '--sh-dust-color': spec.color,
    '--sh-dust-dur':   `${spec.duration}s`,
    '--sh-dust-delay': `${spec.delay}s`,
    '--sh-dust-dx':    `${dx}px`,
    '--sh-dust-dy':    `${dy}px`,
    '--sh-dust-o-min': spec.opacityMin,
    '--sh-dust-o-max': spec.opacityMax,
    '--sh-dust-o-mid': mid,
  } as CSSProperties;
}

// ---------------------------------------------------------------------------
// Layer 5 — Station Hall Dust Particles
// ---------------------------------------------------------------------------

/**
 * Sunlit interior dust motes — 24 hand-placed particles
 * concentrated in the left (0–22%) and right (78–100%) edge zones
 * and the upper ceiling area (0–20% height).
 *
 * The center 40–50% width stays nearly empty for future React content.
 *
 * Mirrors Hero's AtmosphericDustLayer pattern: CSS custom properties +
 * @keyframes dust-float, breakpoint progressive disclosure.
 */
export const StationHallDustLayer = memo(function StationHallDustLayer() {
  return (
    <StationHallLayerShell z={STATION_HALL_Z.dustParticles} label="dustParticles">
      <div className={styles.dustField} data-sh-dust-field aria-hidden="true">
        {STATION_DUST_FIELD.map((spec) => {
          const bpClass = breakpointClass(spec);
          const className = [styles.mote, bpClass].filter(Boolean).join(' ');
          return (
            <span
              key={spec.id}
              className={className}
              style={moteStyle(spec)}
              data-sh-dust={spec.id}
              data-dust-depth={spec.depth}
              aria-hidden="true"
            />
          );
        })}
      </div>
    </StationHallLayerShell>
  );
});

// ---------------------------------------------------------------------------
// Layer 6 — Station Hall Vignette
// ---------------------------------------------------------------------------

/**
 * Edge vignette + top/bottom section fades.
 *
 *   vignetteEdge   — Soft warm-amber darkening of all four edges.
 *   vignetteTop    — Gradient fade from the Hero section above.
 *   vignetteBottom — Gradient fade into the next section below.
 *
 * No animations — static framing overlay.
 */
export const StationHallVignetteLayer = memo(function StationHallVignetteLayer() {
  return (
    <StationHallLayerShell z={STATION_HALL_Z.vignette} label="vignette">
      <div className={styles.vignetteFrame} aria-hidden>
        {/* Soft warm edge darkening */}
        <div className={styles.vignetteEdge} />
        {/* Blend from Hero above */}
        <div className={styles.vignetteTop} />
        {/* Blend into next section below */}
        <div className={styles.vignetteBottom} />
      </div>
    </StationHallLayerShell>
  );
});
