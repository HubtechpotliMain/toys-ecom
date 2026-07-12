'use client';

import { memo } from 'react';
import Image from 'next/image';
import { motion, useReducedMotion } from 'framer-motion';
import { brandEasing } from '@repo/config/tokens';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_BACKGROUND_PATHS } from '@/components/hero/HeroLayers/hero-background.constants';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { useHasMounted } from '@/components/hero/hooks/useHasMounted';

const EASE = brandEasing.delight;

const fadeIn = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.75, ease: EASE } },
};

export const HeroBackground = memo(function HeroBackground() {
  const mounted = useHasMounted();
  const reducedMotion = useReducedMotion();
  const shouldAnimate = mounted && reducedMotion === false;

  const motionProps = shouldAnimate
    ? { initial: 'hidden' as const, animate: 'visible' as const }
    : { initial: false as const };

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.background} layer="background">
      <motion.div className="absolute inset-0" variants={fadeIn} {...motionProps} aria-hidden>
        {/* Mobile: portrait station composition — WebP primary (~142KB) */}
        <div className="absolute inset-0 overflow-hidden lg:hidden">
          <div className="absolute inset-x-0 bottom-0 h-[118%] min-h-full">
            <Image
              src={HERO_BACKGROUND_PATHS.mobile.webp}
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover object-[center_bottom]"
            />
          </div>
        </div>

        {/* Desktop: wide station composition — WebP primary (~174KB) */}
        <div className="absolute inset-0 hidden overflow-hidden lg:block">
          <Image
            src={HERO_BACKGROUND_PATHS.desktop.webp}
            alt=""
            fill
            priority
            sizes="100vw"
            className="origin-right scale-[1.06] object-cover object-[84%_center]"
          />
        </div>
      </motion.div>
    </HeroLayerShell>
  );
});
