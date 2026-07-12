'use client';

import { memo } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { SmileOLetter } from '@/components/home/SmileOLetter';
import { TaglineEngraved } from '@/components/home/TaglineEngraved';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { useHasMounted } from '@/components/hero/hooks/useHasMounted';
import { useHeroTimeline } from '@/components/hero/hooks/useHeroTimeline';
import { HERO_TIMELINE } from '@/components/hero/motion/HeroTimeline';
import { cn } from '@/lib/utils';

/** Warm ivory — luxury sunrise typography */
export const HERO_IVORY = '#FFF8EE';

const KHILONA = ['K', 'H', 'I', 'L', 'O', 'N', 'A'] as const;
const JUNCTION = ['J', 'U', 'N', 'C', 'T', 'I', 'O', 'N'] as const;

const headingClass =
  'font-display text-[clamp(2.25rem,11vw,3.25rem)] font-extrabold uppercase leading-[0.9] tracking-[-0.025em] sm:text-[clamp(2.75rem,9vw,3.5rem)] lg:text-[92px]';

function WelcomeInvitation() {
  return (
    <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
      <span className="h-px w-16 bg-joy-500/80 sm:w-20 lg:w-24" aria-hidden />
      <p className="my-2.5 text-[10px] font-semibold uppercase tracking-[0.38em] text-joy-500 sm:text-[11px] lg:my-3 lg:text-xs">
        Welcome to
      </p>
      <span className="h-px w-16 bg-joy-500/80 sm:w-20 lg:w-24" aria-hidden />
    </div>
  );
}

function HeadingLetters() {
  return (
    <h1
      id="arrival-hero-heading"
      className={`mx-auto max-w-[18ch] text-center lg:mx-0 lg:text-left ${headingClass}`}
      style={{
        color: HERO_IVORY,
        textShadow: '0 2px 20px rgba(15,23,42,0.28)',
      }}
      aria-label="Khilona Junction"
    >
      <span className="block lg:inline" aria-hidden>
        {KHILONA.map((char, index) =>
          char === 'O' ? (
            <SmileOLetter key={`khilona-o-${index}`} landDelay={0} signature animate={false} />
          ) : (
            <span key={`khilona-${char}-${index}`}>{char}</span>
          ),
        )}
      </span>
      <span className="hidden lg:inline" aria-hidden>
        {' '}
      </span>
      <span className="block lg:inline" aria-hidden>
        {JUNCTION.map((char, index) =>
          char === 'O' ? (
            <SmileOLetter key={`junction-o-${index}`} landDelay={0} animate={false} />
          ) : (
            <span key={`junction-${char}-${index}`}>{char}</span>
          ),
        )}
      </span>
    </h1>
  );
}

function HeroCtas({ visible, reducedMotion }: { visible: boolean; reducedMotion: boolean }) {
  return (
    <div
      className={cn(
        'pointer-events-auto mt-8 flex flex-col items-center gap-3 sm:mt-10 sm:flex-row sm:gap-4 lg:mt-12 lg:items-start',
        !visible && !reducedMotion && 'pointer-events-none',
      )}
      data-hero-cta-group
      data-hero-cta-visible={visible ? 'true' : 'false'}
    >
      <motion.div
        initial={false}
        animate={
          visible
            ? { opacity: 1, y: 0 }
            : { opacity: 0, y: 12 }
        }
        transition={
          reducedMotion
            ? { duration: 0 }
            : {
                duration: HERO_TIMELINE.ctaDuration / 1000,
                ease: [0, 0, 0.2, 1],
              }
        }
      >
        <Link
          href="/collections/best-sellers"
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-joy-600 px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-joy-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-400 focus-visible:ring-offset-2"
        >
          Shop Now
        </Link>
      </motion.div>
      <motion.div
        initial={false}
        animate={
          visible
            ? { opacity: 1, y: 0 }
            : { opacity: 0, y: 12 }
        }
        transition={
          reducedMotion
            ? { duration: 0 }
            : {
                duration: HERO_TIMELINE.ctaDuration / 1000,
                ease: [0, 0, 0.2, 1],
                delay: 0.06,
              }
        }
      >
        <Link
          href="/collections/new-arrivals"
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-white/50 bg-white/10 px-6 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
        >
          Explore Collection
        </Link>
      </motion.div>
    </div>
  );
}

function ScrollIndicator({ visible, reducedMotion }: { visible: boolean; reducedMotion: boolean }) {
  return (
    <div
      className={cn(
        'pointer-events-none absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2',
        'flex flex-col items-center gap-1.5',
      )}
      data-hero-scroll-indicator
      data-hero-scroll-visible={visible ? 'true' : 'false'}
      aria-hidden="true"
    >
      <motion.div
        initial={false}
        animate={visible ? { opacity: 0.7 } : { opacity: 0 }}
        transition={reducedMotion ? { duration: 0 } : { duration: 0.45, ease: 'easeOut' }}
      >
        <motion.div
          className="flex h-9 w-5 items-start justify-center rounded-full border border-white/45 pt-1.5"
          animate={
            visible && !reducedMotion
              ? { y: [0, 4, 0] }
              : { y: 0 }
          }
          transition={
            visible && !reducedMotion
              ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
              : { duration: 0 }
          }
        >
          <span className="h-1.5 w-1 rounded-full bg-white/80" />
        </motion.div>
      </motion.div>
    </div>
  );
}

/**
 * Hero copy — visible at 0.0s. CTAs @ 5.5s. Scroll cue @ 6.0s.
 * Layout / typography classes unchanged; only reveal timing wired to timeline.
 */
export const HeroContent = memo(function HeroContent() {
  const mounted = useHasMounted();
  const timeline = useHeroTimeline();
  const reducedMotion = useReducedMotion() === true || timeline.reducedMotion;

  return (
    <HeroLayerShell
      zIndex={HERO_LAYER_Z_INDEX.content}
      layer="content"
      decorative={false}
      className="pointer-events-none"
    >
      <div className="pointer-events-none absolute inset-0">
        <div
          className={[
            'absolute left-1/2 w-full max-w-[min(100%,40rem)] -translate-x-1/2 px-4 sm:px-6',
            'top-[clamp(4.25rem,11vw,5.5rem)]',
            'md:top-[clamp(4.5rem,10vw,6rem)]',
            'lg:left-[5%] lg:top-[4%] lg:max-w-[36rem] lg:-translate-y-14 lg:translate-x-0 lg:px-6',
          ].join(' ')}
        >
          <div className="relative flex flex-col items-center text-center lg:items-start lg:text-left">
            <WelcomeInvitation />

            <div className="relative mt-8 sm:mt-10 lg:mt-12">
              <HeadingLetters />
            </div>

            <div className="relative mt-10 hidden lg:block">
              <TaglineEngraved animate={false} delay={0} />
            </div>

            {mounted ? (
              <HeroCtas visible={timeline.showCta} reducedMotion={reducedMotion} />
            ) : null}
          </div>
        </div>

        <div
          className={[
            'absolute w-full px-4 sm:px-6 lg:hidden',
            'left-1/2 top-[clamp(42%,44vw,48%)] -translate-x-1/2',
          ].join(' ')}
        >
          <div className="flex justify-center">
            <TaglineEngraved animate={false} delay={0} architectural />
          </div>
        </div>

        {mounted ? (
          <ScrollIndicator visible={timeline.showScroll} reducedMotion={reducedMotion} />
        ) : null}
      </div>
    </HeroLayerShell>
  );
});
