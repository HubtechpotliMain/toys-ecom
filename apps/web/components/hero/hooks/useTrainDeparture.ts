'use client';

import { useEffect, useState } from 'react';
import { useScroll, useSpring, useMotionValue } from 'framer-motion';

export function useTrainDeparture(isParked: boolean) {
  const { scrollY } = useScroll();
  const forwardScroll = useMotionValue(0);
  const [hasStartedDeparting, setHasStartedDeparting] = useState(false);

  // Smooth the forward scroll value to create cinematic movement
  // Damping and stiffness chosen for a heavy train feel
  const departureProgress = useSpring(forwardScroll, {
    damping: 40,
    stiffness: 90,
    mass: 1.5,
  });

  useEffect(() => {
    // Only track scroll if the train has fully arrived and parked
    if (!isParked) return;

    return scrollY.on('change', (currentScroll) => {
      // Forward-only logic: only update if the user has scrolled further down
      const maxScroll = forwardScroll.get();
      if (currentScroll > maxScroll) {
        forwardScroll.set(currentScroll);
        
        // As soon as the user starts scrolling down, close the door and start departure
        if (currentScroll > 10 && !hasStartedDeparting) {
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
