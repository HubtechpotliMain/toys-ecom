import { memo, type CSSProperties } from 'react';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { DUST_MOTION } from '@/components/hero/HeroLayers/atmospheric-dust.constants';
import {
  ATMOSPHERIC_DUST_FIELD,
  type AtmosphericDustSpec,
} from '@/components/hero/HeroLayers/atmospheric-dust.data';
import styles from '@/components/hero/HeroLayers/atmospheric-dust-layer.module.css';
import { cn } from '@/lib/utils';

function breakpointClass(spec: AtmosphericDustSpec): string | undefined {
  if (spec.minBreakpoint === 'tablet') return styles.fromTablet;
  if (spec.minBreakpoint === 'desktop') return styles.fromDesktop;
  return undefined;
}

function moteStyle(spec: AtmosphericDustSpec): CSSProperties {
  const mid = (spec.opacityMin + spec.opacityMax) / 2;
  const driftX = Math.max(-DUST_MOTION.driftXMax, Math.min(DUST_MOTION.driftXMax, spec.driftX));
  const driftY = Math.max(DUST_MOTION.driftY, spec.driftY);

  return {
    '--dust-x': `${spec.left}%`,
    '--dust-y': `${spec.top}%`,
    '--dust-size': `${spec.size}px`,
    '--dust-color': spec.color,
    '--dust-dur': `${spec.duration}s`,
    '--dust-delay': `${spec.delay}s`,
    '--dust-dx': `${driftX}px`,
    '--dust-dy': `${driftY}px`,
    '--dust-o-min': spec.opacityMin,
    '--dust-o-max': spec.opacityMax,
    '--dust-o-mid': mid,
  } as CSSProperties;
}

/** Premium atmospheric dust — sunlit lobby motes (Task 3.4) */
export const AtmosphericDustLayer = memo(function AtmosphericDustLayer() {
  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.ambientParticles} layer="ambientParticles">
      <div className={styles.field} data-hero-dust-field aria-hidden="true">
        {ATMOSPHERIC_DUST_FIELD.map((spec) => (
          <span
            key={spec.id}
            className={cn(styles.mote, breakpointClass(spec))}
            style={moteStyle(spec)}
            data-hero-dust={spec.id}
            data-dust-depth={spec.depth}
            aria-hidden="true"
          />
        ))}
      </div>
    </HeroLayerShell>
  );
});
