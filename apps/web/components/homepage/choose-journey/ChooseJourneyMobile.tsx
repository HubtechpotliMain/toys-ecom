'use client';

import { memo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';

import type { ChooseJourneySectionData } from './types';
import {
  headingVariants,
  subtitleVariants,
  reducedMotionHeadingVariants,
  sectionVariants,
} from './animations';
import { MOBILE_JOURNEY_PLATFORMS as mobilePlatforms } from './constants';

interface ChooseJourneyMobileProps {
  section: ChooseJourneySectionData;
}

/**
 * Mobile Choose Your Journey — below `lg`.
 * One full production artwork per row; no CSS cards.
 */
export const ChooseJourneyMobile = memo(function ChooseJourneyMobile({
  section,
}: ChooseJourneyMobileProps) {
  const shouldReduceMotion = useReducedMotion() === true;
  const headingMotion = shouldReduceMotion
    ? reducedMotionHeadingVariants
    : headingVariants;
  const subtitleMotion = shouldReduceMotion
    ? reducedMotionHeadingVariants
    : subtitleVariants;

  return (
    <motion.div
      className="relative z-10 mx-auto px-5 pt-8 pb-12"
      variants={sectionVariants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.15 }}
    >
      <header className="mx-auto flex max-w-2xl flex-col items-center text-center">
        <motion.p
          variants={headingMotion}
          className="mb-3 inline-flex items-center gap-2.5 rounded-full border border-joy-500/25 bg-gradient-to-b from-white/70 to-joy-50/55 px-4 py-1.5 text-[10px] font-bold uppercase tracking-[0.28em] text-joy-800/80 shadow-[0_1px_0_rgba(255,255,255,0.65)_inset,0_8px_20px_-12px_rgba(120,70,20,0.35)] backdrop-blur-[2px]"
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

        <motion.h2
          id="choose-your-journey-heading"
          variants={headingMotion}
          className="font-display text-[clamp(1.95rem,5vw,3.05rem)] font-bold leading-[1.08] tracking-[-0.028em] text-transparent bg-clip-text bg-gradient-to-br from-[#2a1a0e] via-[#5c3318] to-joy-700 drop-shadow-[0_1px_0_rgba(255,255,255,0.35)]"
        >
          {section.heading}
        </motion.h2>

        <motion.div
          variants={headingMotion}
          className="mt-3 flex items-center gap-2.5"
        >
          <span
            aria-hidden
            className="h-px w-10 rounded-full bg-gradient-to-r from-transparent via-joy-400/55 to-joy-500/70"
          />
          <span
            aria-hidden
            className="h-2 w-2 rotate-45 rounded-[2px] border border-joy-500/55 bg-gradient-to-br from-joy-300/90 to-joy-600/80 shadow-[0_0_0_3px_rgba(234,140,40,0.12)]"
          />
          <span
            aria-hidden
            className="h-px w-10 rounded-full bg-gradient-to-l from-transparent via-joy-400/55 to-joy-500/70"
          />
        </motion.div>

        <motion.p
          variants={subtitleMotion}
          className="mt-3 max-w-[36rem] text-pretty text-[1.0625rem] font-medium leading-relaxed tracking-[0.01em] text-[#4a2c16] drop-shadow-[0_1px_0_rgba(255,248,235,0.55)]"
        >
          {section.subtitle}
        </motion.p>
      </header>

      <ul role="list" className="mt-4 flex list-none flex-col gap-0 p-0 [&>li+li]:-mt-16">
        {mobilePlatforms.map((platform) => (
          <li key={platform.href} className="w-full list-none">
            <Link
              href={platform.href}
              aria-label={platform.alt}
              className={[
                'block w-full origin-center',
                'transform-gpu will-change-transform',
                'transition-transform duration-[250ms] ease-out',
                'motion-safe:active:scale-[0.98]',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-600 focus-visible:ring-offset-4',
              ].join(' ')}
            >
              <Image
                src={platform.image}
                alt={platform.alt}
                width={1536}
                height={1024}
                quality={100}
                loading="lazy"
                decoding="async"
                fetchPriority="low"
                sizes="100vw"
                className="mx-auto h-auto w-full object-contain"
              />
            </Link>
          </li>
        ))}
      </ul>
    </motion.div>
  );
});
