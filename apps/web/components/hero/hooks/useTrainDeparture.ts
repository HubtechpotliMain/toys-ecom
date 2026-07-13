'use client';

import { useEffect, useState } from 'react';
import { useScroll, useSpring, useMotionValue } from 'framer-motion';
import { HERO_TRAIN } from '@/components/hero/HeroLayers/hero-train.constants';

export function useTrainDeparture(isParked: boolean) {
  const { scrollY } = useScroll();
  const forwardScroll = useMotionValue(0);
  const [hasStartedDeparting, setHasStartedDeparting] = useState(false);

  // Heavier spring — small touch scrolls must not rocket the consist
  const departureProgress = useSpring(forwardScroll, {
    damping: 48,
    stiffness: 55,
    mass: 2.2,
  });

  useEffect(() => {
    if (!isParked) return;

    return scrollY.on('change', (currentScroll) => {
      const maxScroll = forwardScroll.get();
      if (currentScroll > maxScroll) {
        forwardScroll.set(currentScroll);

        if (currentScroll > HERO_TRAIN.departureStartPx && !hasStartedDeparting) {
          setHasStartedDeparting(true);
        }
      }
    });
  }, [scrollY, forwardScroll, isParked, hasStartedDeparting]);

  return {
    departureProgress,
    hasStartedDeparting,
  };
}
