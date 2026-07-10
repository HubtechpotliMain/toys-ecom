'use client';

import { useSyncExternalStore } from 'react';
import Image from 'next/image';
import { motion, useReducedMotion } from 'framer-motion';
import { brandEasing } from '@repo/config/tokens';
import { HeroTypography } from '@/components/home/HeroTypography';

const DESKTOP_BG = '/hero/background-desktop.webp.webp';
const MOBILE_BG = '/hero/background-mobile.webp.webp';

const EASE = brandEasing.delight;

const fadeIn = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.75, ease: EASE } },
};

function useHasMounted() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

export function ArrivalHero() {
  const mounted = useHasMounted();
  const reducedMotion = useReducedMotion();
  const shouldAnimate = mounted && reducedMotion === false;

  const motionProps = shouldAnimate
    ? { initial: 'hidden' as const, animate: 'visible' as const }
    : { initial: false as const };

  return (
    <section
      aria-labelledby="arrival-hero-heading"
      className="relative -mt-px min-h-[100svh] w-full overflow-hidden bg-[#8ec0e8] lg:bg-transparent"
    >
      <motion.div
        className="absolute inset-0"
        variants={fadeIn}
        {...motionProps}
        aria-hidden
      >
        {/* Mobile — bottom-anchored, fills edge-to-edge (no top gap) */}
        <div className="absolute inset-0 overflow-hidden lg:hidden">
          <div className="absolute inset-x-0 bottom-0 h-[118%] min-h-full">
            <Image
              src={MOBILE_BG}
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover object-[center_bottom]"
            />
          </div>
        </div>

        {/* Desktop — station dominates ~60–62% of frame */}
        <div className="absolute inset-0 hidden overflow-hidden lg:block">
          <Image
            src={DESKTOP_BG}
            alt=""
            fill
            priority
            sizes="100vw"
            className="origin-right scale-[1.06] object-cover object-[84%_center]"
          />
        </div>
      </motion.div>

      {/* Typography layers — sky block + station engraved name */}
      <div className="pointer-events-none absolute inset-0 z-10">
        <HeroTypography />
      </div>
    </section>
  );
}
