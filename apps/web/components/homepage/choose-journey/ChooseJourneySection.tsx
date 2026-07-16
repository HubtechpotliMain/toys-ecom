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

// ---------------------------------------------------------------------------
// Sub-component: Animated ambient particles
// Rendered purely with CSS/SVG — no JS loop, no layout shifts.
// ---------------------------------------------------------------------------

function AmbientParticles() {
  /*
   * 12 hand-placed particles:  each is a tiny warm-gold circle
   * animated by a pure-CSS @keyframes float defined inside the <style> tag.
   * Positions are deterministic (not random) to avoid hydration mismatches.
   */
  const particles = [
    { x: '8%',  y: '15%', size: 5,  delay: '0s',    dur: '7s'  },
    { x: '18%', y: '72%', size: 3,  delay: '1.2s',  dur: '9s'  },
    { x: '32%', y: '28%', size: 4,  delay: '0.4s',  dur: '8s'  },
    { x: '45%', y: '85%', size: 2,  delay: '2.1s',  dur: '11s' },
    { x: '58%', y: '12%', size: 5,  delay: '0.8s',  dur: '6s'  },
    { x: '67%', y: '62%', size: 3,  delay: '1.7s',  dur: '10s' },
    { x: '76%', y: '38%', size: 4,  delay: '0.3s',  dur: '7.5s'},
    { x: '85%', y: '78%', size: 2,  delay: '2.5s',  dur: '9s'  },
    { x: '91%', y: '22%', size: 3,  delay: '1.1s',  dur: '8.5s'},
    { x: '25%', y: '50%', size: 2,  delay: '3s',    dur: '12s' },
    { x: '72%', y: '90%', size: 4,  delay: '0.6s',  dur: '7s'  },
    { x: '50%', y: '45%', size: 2,  delay: '1.9s',  dur: '10s' },
  ] as const;

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Inline keyframes — avoids external stylesheet dependency */}
      <style>{`
        @keyframes kj-float {
          0%, 100% { transform: translateY(0px) scale(1); opacity: 0.18; }
          50%       { transform: translateY(-14px) scale(1.15); opacity: 0.38; }
        }
        @media (prefers-reduced-motion: reduce) {
          .kj-particle { animation: none !important; }
        }
      `}</style>

      {particles.map((p, i) => (
        <span
          key={i}
          className="kj-particle absolute rounded-full"
          style={{
            left: p.x,
            top: p.y,
            width: p.size,
            height: p.size,
            background:
              'radial-gradient(circle, rgba(214,174,96,0.7) 0%, rgba(214,174,96,0.2) 100%)',
            animation: `kj-float ${p.dur} ease-in-out ${p.delay} infinite`,
          }}
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-component: Section background — all CSS, no images
// ---------------------------------------------------------------------------

function StationBackground() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* ── Layer 1: Warm cream luxury base gradient ──────────────────── */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(175deg, #f5f0e8 0%, #f8f4ec 18%, #faf7f2 38%, #f9f6f0 62%, #f5f0e8 85%, #f2ebe0 100%)',
        }}
      />

      {/* ── Layer 2: Soft sunlight radial glow (top-right warmth) ─────── */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 55% at 70% -5%, rgba(255,215,120,0.22) 0%, transparent 65%)',
        }}
      />

      {/* ── Layer 3: Secondary warm glow (bottom-left anchor) ─────────── */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 50% at -5% 110%, rgba(255,190,80,0.12) 0%, transparent 60%)',
        }}
      />

      {/* ── Layer 4: Very subtle marble / platform texture via SVG ─────── */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.028]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <filter id="kj-marble">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.65 0.28"
            numOctaves="4"
            seed="8"
            result="noise"
          />
          <feColorMatrix
            type="saturate"
            values="0"
            in="noise"
            result="grey"
          />
          <feBlend in="SourceGraphic" in2="grey" mode="multiply" result="blend" />
          <feComposite in="SourceGraphic" in2="blend" operator="in" />
        </filter>
        <rect width="100%" height="100%" filter="url(#kj-marble)" />
      </svg>

      {/* ── Layer 5: Vignette — soft dark edge fade ─────────────────────── */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 100% 100% at 50% 50%, transparent 40%, rgba(80,58,28,0.07) 100%)',
        }}
      />

      {/* ── Layer 6: Top separator fade (blends from Hero) ────────────── */}
      <div
        className="absolute inset-x-0 top-0 h-24"
        style={{
          background:
            'linear-gradient(180deg, rgba(243,239,232,0.95) 0%, transparent 100%)',
        }}
      />

      {/* ── Layer 7: Bottom fade (into next section) ──────────────────── */}
      <div
        className="absolute inset-x-0 bottom-0 h-16"
        style={{
          background:
            'linear-gradient(0deg, rgba(245,240,232,0.8) 0%, transparent 100%)',
        }}
      />

      {/* ── Ambient particles ─────────────────────────────────────────── */}
      <AmbientParticles />
    </div>
  );
}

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
      className="relative overflow-hidden pt-20 pb-16 md:pt-28 md:pb-[88px] lg:pt-[120px] lg:pb-24"
    >
      {/* ── Atmospheric CSS background (no images) ─────────────────── */}
      <StationBackground />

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
