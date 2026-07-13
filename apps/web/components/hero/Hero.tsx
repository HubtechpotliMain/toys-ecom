'use client';

import { memo } from 'react';
import { HeroBackground } from '@/components/hero/HeroLayers/HeroBackground';
import { StationDetailsLayer } from '@/components/hero/HeroLayers/StationDetailsLayer';
import { AtmosphericDustLayer } from '@/components/hero/HeroLayers/AtmosphericDustLayer';
import { AtmosphericHazeLayer } from '@/components/hero/HeroLayers/AtmosphericHazeLayer';
import { ClockLayer } from '@/components/hero/HeroLayers/ClockLayer';
import { HeroTrainLayer } from '@/components/hero/HeroLayers/HeroTrainLayer';
import { HeroContent } from '@/components/hero/HeroContent';
import { DEBUG_HERO_LAYERS } from '@/components/hero/hero-debug';
import debugStyles from '@/components/hero/hero-debug.module.css';
import { cn } from '@/lib/utils';

export const Hero = memo(function Hero() {
  return (
    <section
      data-hero-root
      data-hero-debug={DEBUG_HERO_LAYERS ? 'true' : undefined}
      aria-labelledby="arrival-hero-heading"
      className={cn(
        'relative -mt-px min-h-[100svh] w-full overflow-hidden bg-[#8ec0e8] lg:bg-transparent',
        '[container-type:size]',
        DEBUG_HERO_LAYERS && debugStyles.debugRoot,
      )}
    >
      <HeroBackground />
      <StationDetailsLayer />
      <AtmosphericHazeLayer />
      <AtmosphericDustLayer />
      <HeroTrainLayer />
      <ClockLayer />
      <HeroContent />
    </section>
  );
});
