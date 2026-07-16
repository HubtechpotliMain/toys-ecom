'use client';

import type { CSSProperties } from 'react';
import { memo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';

import type { PlatformCardProps } from './types';
import {
  cardVariants,
  reducedMotionCardVariants,
  platformNumberVariants,
  CARD_HOVER_MOTION,
} from './animations';

// ---------------------------------------------------------------------------
// CSS custom property shape (strictly typed)
// ---------------------------------------------------------------------------

// CSS custom properties are injected via inline style cast.
// TypeScript's CSSProperties doesn't accept arbitrary CSS vars,
// so we widen with `Record<string, unknown>` and cast.
type CardVarStyle = CSSProperties & Record<string, string | number>;

// ---------------------------------------------------------------------------
// Illustration fallback emoji map — keeps cards visually distinct even
// before real illustrations are ready.
// ---------------------------------------------------------------------------

const PLATFORM_FALLBACK_EMOJIS: Record<string, string> = {
  '01': '🌟',
  '02': '🏎️',
  '03': '🔧',
  '04': '🏰',
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const PlatformCard = memo(function PlatformCard({
  platform,
  index,
}: PlatformCardProps) {
  const shouldReduceMotion = useReducedMotion() === true;

  const ariaLabel = [
    `Platform ${platform.platformNumber}:`,
    platform.title,
    '—',
    platform.description,
    platform.buttonText,
  ].join(' ');

  const motionStyle: CardVarStyle = {
    '--card-lift': `${CARD_HOVER_MOTION.liftY}px`,
    '--card-scale': CARD_HOVER_MOTION.scale,
    '--card-press': CARD_HOVER_MOTION.pressScale,
    '--card-arrow': `${CARD_HOVER_MOTION.arrowSlideX}px`,
    '--card-duration': `${CARD_HOVER_MOTION.durationMs}ms`,
    '--card-press-duration': `${CARD_HOVER_MOTION.pressDurationMs}ms`,
  };

  const chosenCardVariants = shouldReduceMotion
    ? reducedMotionCardVariants
    : cardVariants;

  // Derive illustration — use next/image for local paths, fallback to emoji
  const hasIllustration =
    platform.illustration &&
    !platform.illustration.includes('.svg') // SVGs handled below
      ? platform.illustration
      : null;

  const isSvgIllustration =
    platform.illustration && platform.illustration.includes('.svg');

  const fallbackEmoji =
    PLATFORM_FALLBACK_EMOJIS[platform.platformNumber] ?? '🎮';

  return (
    <motion.li
      variants={chosenCardVariants}
      className="min-w-0 list-none"
      aria-label={ariaLabel}
    >
      <Link
        href={platform.href}
        className={[
          /* Base layout */
          'group relative flex h-full flex-col overflow-hidden',
          /* Shape */
          'rounded-[1.25rem]',
          /* Glass effect — warm cream glass with subtle blur */
          'bg-[rgba(255,252,245,0.82)] backdrop-blur-[2px]',
          /* Border — very soft warm gold tint */
          'border border-[rgba(214,174,96,0.18)]',
          /* Warm luxury shadow */
          'shadow-[0_2px_8px_-2px_rgba(180,130,40,0.08),0_8px_24px_-6px_rgba(180,130,40,0.10)]',
          /* Padding */
          'p-7 sm:p-8',
          /* Smooth transitions — GPU-only props */
          'transition-[transform,box-shadow,border-color,background-color]',
          'duration-[var(--card-duration)] ease-out',
          /* Hover — fine pointer only */
          'hover:[@media(hover:hover)_and_(pointer:fine)]:translate-y-[var(--card-lift)]',
          'hover:[@media(hover:hover)_and_(pointer:fine)]:scale-[var(--card-scale)]',
          'hover:[@media(hover:hover)_and_(pointer:fine)]:border-[rgba(214,174,96,0.42)]',
          'hover:[@media(hover:hover)_and_(pointer:fine)]:bg-[rgba(255,252,245,0.96)]',
          'hover:[@media(hover:hover)_and_(pointer:fine)]:shadow-[0_4px_16px_-4px_rgba(180,130,40,0.14),0_16px_40px_-8px_rgba(180,130,40,0.18)]',
          /* Active press */
          'active:scale-[var(--card-press)] active:transition-[transform] active:duration-[var(--card-press-duration)]',
          /* Focus visible ring */
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500/70 focus-visible:ring-offset-2',
          /* Cursor */
          'cursor-pointer',
        ].join(' ')}
        style={motionStyle}
        tabIndex={0}
      >
        {/* ── Ambient glow overlay on hover ─────────────────────────── */}
        <span
          aria-hidden
          className={[
            'pointer-events-none absolute inset-0 rounded-[1.25rem] opacity-0',
            'bg-[radial-gradient(ellipse_at_60%_0%,rgba(255,200,80,0.12)_0%,transparent_65%)]',
            'transition-opacity duration-[var(--card-duration)] ease-out',
            'group-hover:[@media(hover:hover)_and_(pointer:fine)]:opacity-100',
          ].join(' ')}
        />

        {/* ── Platform number ───────────────────────────────────────── */}
        <motion.span
          variants={platformNumberVariants}
          initial="idle"
          animate={shouldReduceMotion ? 'idle' : 'glow'}
          className={[
            'inline-flex items-center gap-1.5',
            'text-[10px] font-bold uppercase tracking-[0.28em]',
            'text-joy-700/60',
            /* Glow on hover */
            'transition-colors duration-[var(--card-duration)] ease-out',
            'group-hover:[@media(hover:hover)_and_(pointer:fine)]:text-joy-600',
          ].join(' ')}
        >
          <span
            aria-hidden
            className="h-px w-4 rounded-full bg-joy-400/50 transition-all duration-[var(--card-duration)] group-hover:[@media(hover:hover)_and_(pointer:fine)]:w-6 group-hover:[@media(hover:hover)_and_(pointer:fine)]:bg-joy-500/70"
          />
          Platform {platform.platformNumber}
        </motion.span>

        {/* ── Illustration ──────────────────────────────────────────── */}
        <div
          className={[
            'relative mt-5 flex h-[6.5rem] w-full items-center justify-center',
            'overflow-hidden rounded-xl',
            'bg-gradient-to-br from-joy-50/80 to-surface-cloud',
            'transition-all duration-[var(--card-duration)] ease-out',
            'group-hover:[@media(hover:hover)_and_(pointer:fine)]:from-joy-100/70',
          ].join(' ')}
          aria-hidden
        >
          {hasIllustration ? (
            <Image
              src={hasIllustration}
              alt=""
              fill
              className="object-contain p-3"
              loading="lazy"
              sizes="(max-width: 768px) 80vw, (max-width: 1024px) 40vw, 25vw"
            />
          ) : isSvgIllustration ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={platform.illustration}
              alt=""
              className="h-20 w-20 object-contain transition-transform duration-[var(--card-duration)] ease-out group-hover:[@media(hover:hover)_and_(pointer:fine)]:scale-110"
              loading="lazy"
            />
          ) : (
            /* Emoji fallback while illustrations are being prepared */
            <span
              className="select-none text-5xl leading-none transition-transform duration-[var(--card-duration)] ease-out group-hover:[@media(hover:hover)_and_(pointer:fine)]:scale-110"
              role="img"
              aria-label={platform.title}
            >
              {fallbackEmoji}
            </span>
          )}
        </div>

        {/* ── Title ─────────────────────────────────────────────────── */}
        <h3
          className={[
            'mt-5 font-display text-[1.3125rem] font-bold leading-snug tracking-[-0.018em]',
            'text-surface-ink',
            'transition-colors duration-[var(--card-duration)] ease-out',
            'group-hover:[@media(hover:hover)_and_(pointer:fine)]:text-joy-900',
          ].join(' ')}
        >
          {platform.title}
        </h3>

        {/* ── Description ───────────────────────────────────────────── */}
        <p
          className={[
            'mt-3 flex-1 text-[0.9375rem] leading-relaxed',
            'text-surface-ink-muted',
            'transition-colors duration-[var(--card-duration)] ease-out',
            'group-hover:[@media(hover:hover)_and_(pointer:fine)]:text-surface-ink/75',
          ].join(' ')}
        >
          {platform.description}
        </p>

        {/* ── CTA row ───────────────────────────────────────────────── */}
        <span
          className={[
            'mt-6 inline-flex items-center gap-2',
            'text-[0.8125rem] font-semibold uppercase tracking-[0.12em]',
            'text-joy-700',
            'transition-colors duration-[var(--card-duration)] ease-out',
            'group-hover:[@media(hover:hover)_and_(pointer:fine)]:text-joy-600',
          ].join(' ')}
          aria-hidden /* the Link already has the full aria-label */
        >
          {platform.buttonText}
          <ArrowRight
            className={[
              'h-3.5 w-3.5 flex-shrink-0',
              'translate-x-0 transition-transform duration-[var(--card-duration)] ease-out',
              'group-hover:[@media(hover:hover)_and_(pointer:fine)]:translate-x-[var(--card-arrow)]',
            ].join(' ')}
            aria-hidden
          />
        </span>
      </Link>
    </motion.li>
  );
});
