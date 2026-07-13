'use client';

import { memo, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { useHasMounted } from '@/components/hero/hooks/useHasMounted';
import { useClockAnimation } from '@/components/hero/hooks/useClockAnimation';
import { HERO_CLOCK_CONFIG } from '@/components/hero/HeroLayers/hero-clock.constants';
import { cn } from '@/lib/utils';
import styles from '@/components/hero/HeroLayers/hero-clock-layer.module.css';

const ClockHands = () => (
  <>
    <div className={cn(styles.hand, styles.hourHand)} />
    <div className={cn(styles.hand, styles.minuteHand)} />
    <div className={cn(styles.hand, styles.secondHand)} />
    <div className={styles.centerPin}>
      <div className={styles.centerPinInner} />
    </div>
  </>
);

/** Animated station clock hands synced with background drift */
export const ClockLayer = memo(function ClockLayer() {
  const mounted = useHasMounted();
  const reducedMotion = useReducedMotion() === true;
  const drift = mounted && !reducedMotion;
  
  const desktopRef = useRef<HTMLDivElement>(null);
  const mobileRef = useRef<HTMLDivElement>(null);

  // RAF loops update CSS variables on these refs for zero-render ticking
  useClockAnimation(desktopRef);
  useClockAnimation(mobileRef);

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.clock} layer="clock">
      <div className={styles.frame} aria-hidden>
        {/* Mobile Clock */}
        <div className={cn(styles.drift, drift && styles.driftActive, 'lg:hidden')}>
          <div 
            className={styles.clockContainer}
            style={{
              '--bg-aspect': '941/1672',
            } as React.CSSProperties}
          >
            <div 
              ref={mobileRef}
              className={styles.clockCenter}
              style={{
                '--clock-cx': `${HERO_CLOCK_CONFIG.mobile.centerX * 100}%`,
                '--clock-cy': `${HERO_CLOCK_CONFIG.mobile.centerY * 100}%`,
                '--clock-size': `${HERO_CLOCK_CONFIG.mobile.size * 100}%`,
              } as React.CSSProperties}
            >
              <div className={styles.shadowWrapper}>
                <ClockHands />
              </div>
              <div className={styles.handsWrapper}>
                <ClockHands />
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Clock */}
        <div className={cn(styles.drift, drift && styles.driftActive, 'hidden lg:block')}>
          <div 
            className={styles.clockContainer}
            style={{
              '--bg-aspect': '1672/941',
            } as React.CSSProperties}
          >
            <div 
              ref={desktopRef}
              className={styles.clockCenter}
              style={{
                '--clock-cx': `${HERO_CLOCK_CONFIG.desktop.centerX * 100}%`,
                '--clock-cy': `${HERO_CLOCK_CONFIG.desktop.centerY * 100}%`,
                '--clock-size': `${HERO_CLOCK_CONFIG.desktop.size * 100}%`,
              } as React.CSSProperties}
            >
              <div className={styles.shadowWrapper}>
                <ClockHands />
              </div>
              <div className={styles.handsWrapper}>
                <ClockHands />
              </div>
            </div>
          </div>
        </div>
      </div>
    </HeroLayerShell>
  );
});
