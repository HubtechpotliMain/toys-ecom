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
      className="relative isolate overflow-hidden bg-[#eee5d7] pt-24 pb-16 md:pt-28 md:pb-[88px] lg:pt-32 lg:pb-24"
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
        {/* Header — premium station-sign treatment */}
        <header className="mx-auto flex max-w-2xl flex-col items-center text-center">
          {/* Eyebrow — framed station board */}
          <motion.p
            variants={headingMotion}
            className="mb-5 inline-flex items-center gap-2.5 rounded-full border border-joy-500/25 bg-gradient-to-b from-white/70 to-joy-50/55 px-4 py-1.5 text-[10px] font-bold uppercase tracking-[0.28em] text-joy-800/80 shadow-[0_1px_0_rgba(255,255,255,0.65)_inset,0_8px_20px_-12px_rgba(120,70,20,0.35)] backdrop-blur-[2px]"
          >
            <span
              aria-hidden
              className="h-1.5 w-1.5 rounded-full bg-joy-500/80 shadow-[0_0_0_3px_rgba(234,140,40,0.18)]"
            />
            Khilona Junction Station
            <span
              aria-hidden
              className="h-1.5 w-1.5 rounded-full bg-joy-500/80 shadow-[0_0_0_3px_rgba(234,140,40,0.18)]"
            />
          </motion.p>

          {/* Main heading */}
          <motion.h2
            id="choose-your-journey-heading"
            variants={headingMotion}
            className="font-display text-[clamp(1.95rem,5vw,3.05rem)] font-bold leading-[1.08] tracking-[-0.028em] text-transparent bg-clip-text bg-gradient-to-br from-[#2a1a0e] via-[#5c3318] to-joy-700 drop-shadow-[0_1px_0_rgba(255,255,255,0.35)]"
          >
            {section.heading}
          </motion.h2>

          {/* Decorative ticket-rule */}
          <motion.div
            variants={headingMotion}
            className="mt-5 flex items-center gap-2.5"
          >
            <span
              aria-hidden
              className="h-px w-10 rounded-full bg-gradient-to-r from-transparent via-joy-400/55 to-joy-500/70 sm:w-14"
            />
            <span
              aria-hidden
              className="h-2 w-2 rotate-45 rounded-[2px] border border-joy-500/55 bg-gradient-to-br from-joy-300/90 to-joy-600/80 shadow-[0_0_0_3px_rgba(234,140,40,0.12)]"
            />
            <span
              aria-hidden
              className="h-px w-10 rounded-full bg-gradient-to-l from-transparent via-joy-400/55 to-joy-500/70 sm:w-14"
            />
          </motion.div>

          {/* Subtitle */}
          <motion.p
            variants={subtitleMotion}
            className="mt-5 max-w-[36rem] text-pretty text-[1.0625rem] font-medium leading-relaxed tracking-[0.01em] text-surface-ink/75 sm:text-[1.125rem]"
          >
            {section.subtitle}
          </motion.p>
        </header>

        {/* Platform card grid */}
        <ul
          role="list"
          className={[
            /* Clearance for half-seated badges under the subtitle. */
            'mt-20 list-none p-0',
            'grid grid-cols-1 gap-8',
            'md:mt-24 md:grid-cols-2',
            'lg:mt-28 lg:grid-cols-4 lg:gap-2',
            'xl:mt-32 xl:gap-4',
          ].join(' ')}
        >
          {activePlatforms.map((platform) => (
            <PlatformCard key={platform.id} platform={platform} />
          ))}
        </ul>
      </motion.div>
    </section>
  );
});
