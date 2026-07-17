'use client';

import { memo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

import type { ChooseJourneySectionProps } from './types';
import { CHOOSE_JOURNEY_MOCK_DATA } from './constants';
import { PlatformCard } from './PlatformCard';
import {
  sectionVariants,
  headingVariants,
  subtitleVariants,
  gridVariants,
  reducedMotionHeadingVariants,
} from './animations';
import { StationHallBackground } from './StationHall';

// StationBackground is now handled by the full StationHall layer system.

// ---------------------------------------------------------------------------
// Main section
// ---------------------------------------------------------------------------

export const ChooseJourneySection = memo(function ChooseJourneySection({
  data,
}: ChooseJourneySectionProps) {
  const shouldReduceMotion = useReducedMotion() === true;

  /* Merge prop data with mock fallback */
  const section = data ?? CHOOSE_JOURNEY_MOCK_DATA;

  /* Don't render if disabled by admin */
  if (!section.enabled) return null;

  /* Sort + filter platforms */
  const activePlatforms = [...section.platforms]
    .filter((p) => p.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const headingMotion = shouldReduceMotion
    ? reducedMotionHeadingVariants
    : headingVariants;
  const subtitleMotion = shouldReduceMotion
    ? reducedMotionHeadingVariants
    : subtitleVariants;

  return (
    <section
      aria-labelledby="choose-your-journey-heading"
      className="relative isolate overflow-hidden bg-[#eee5d7] pt-36 pb-16 md:pt-44 md:pb-[88px] lg:pt-52 lg:pb-24"
    >
      {/* ── Station Hall layered environment (Milestone 1) ─────────── */}
      <StationHallBackground />

      {/* ── Content ──────────────────────────────────────────────────── */}
      <motion.div
        className="container relative z-10 mx-auto px-4"
        variants={sectionVariants}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.15 }}
      >
        {/* Header */}
        <header className="mx-auto flex max-w-2xl flex-col items-center text-center">
          {/* Eyebrow label — station board motif */}
          <motion.p
            variants={headingMotion}
            className="mb-4 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.32em] text-joy-700/60"
          >
            <span aria-hidden className="h-px w-5 rounded-full bg-joy-400/50" />
            Khilona Junction Station
            <span aria-hidden className="h-px w-5 rounded-full bg-joy-400/50" />
          </motion.p>

          {/* Main heading */}
          <motion.h2
            id="choose-your-journey-heading"
            variants={headingMotion}
            className="font-display text-[clamp(1.875rem,4.8vw,2.875rem)] font-bold leading-[1.12] tracking-[-0.022em] text-surface-ink"
          >
            {section.heading}
          </motion.h2>

          {/* Decorative rule */}
          <motion.div
            variants={headingMotion}
            className="mt-5 flex items-center gap-3"
          >
            <span
              aria-hidden
              className="h-px w-12 rounded-full bg-gradient-to-r from-transparent to-joy-400/50"
            />
            <span
              aria-hidden
              className="h-1.5 w-1.5 rounded-full bg-joy-400/70"
            />
            <span
              aria-hidden
              className="h-px w-12 rounded-full bg-gradient-to-l from-transparent to-joy-400/50"
            />
          </motion.div>

          {/* Subtitle */}
          <motion.p
            variants={subtitleMotion}
            className="mt-5 max-w-[38rem] text-pretty text-[1.0625rem] leading-relaxed text-surface-ink-muted"
          >
            {section.subtitle}
          </motion.p>
        </header>

        {/* Platform card grid */}
        <motion.ul
          role="list"
          variants={gridVariants}
          className={[
            'mt-12 list-none p-0',
            'grid grid-cols-1 gap-5',
            'sm:gap-6',
            'md:mt-14 md:grid-cols-2 md:gap-6',
            'lg:mt-16 lg:grid-cols-4 lg:gap-5',
            'xl:gap-7',
          ].join(' ')}
        >
          {activePlatforms.map((platform, index) => (
            <PlatformCard
              key={platform.id}
              platform={platform}
              index={index}
            />
          ))}
        </motion.ul>
      </motion.div>
    </section>
  );
});
