'use client';

import { memo } from 'react';
import { HeroBackground } from '@/components/hero/HeroLayers/HeroBackground';
import { AmbientBirdsLayer } from '@/components/hero/HeroLayers/AmbientBirdsLayer';
import { MorningLightLayer } from '@/components/hero/HeroLayers/MorningLightLayer';
import { StationDetailsLayer } from '@/components/hero/HeroLayers/StationDetailsLayer';
import { AtmosphericDustLayer } from '@/components/hero/HeroLayers/AtmosphericDustLayer';
import { AtmosphericHazeLayer } from '@/components/hero/HeroLayers/AtmosphericHazeLayer';
import { ClockLayer } from '@/components/hero/HeroLayers/ClockLayer';
import { HeroTrainLayer } from '@/components/hero/HeroLayers/HeroTrainLayer';
import { TrainEffectsLayer } from '@/components/hero/HeroLayers/TrainEffectsLayer';
import { HeroHeatDistortion } from '@/components/hero/HeroLayers/HeroHeatDistortion';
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
        'relative w-full overflow-hidden bg-[#8ec0e8] lg:bg-transparent',
        '[container-type:size]',
        // Mobile: tuck under sticky header; plate aspect so contain fills (no letterbox gaps)
        'max-lg:-mt-[calc(4rem+env(safe-area-inset-top))] max-lg:aspect-[941/1672] max-lg:min-h-0',
        // Desktop: full viewport under chrome
        'lg:-mt-px lg:min-h-[100svh]',
        DEBUG_HERO_LAYERS && debugStyles.debugRoot,
      )}
    >
      <HeroBackground />
      <AmbientBirdsLayer />
      <MorningLightLayer />
      <StationDetailsLayer />
      <AtmosphericHazeLayer />
      <AtmosphericDustLayer />
      <HeroTrainLayer />
      {/* Milestone 7 — cinematic brake dust, mist, steam & wheel particles */}
      <TrainEffectsLayer />
      {/* Milestone 7 — heat distortion shimmer (SVG feTurbulence) */}
      <HeroHeatDistortion />
      <ClockLayer />
      <HeroContent />
    </section>
  );
});

