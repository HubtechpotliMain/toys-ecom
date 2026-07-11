'use client';

import { memo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { brandEasing } from '@repo/config/tokens';
import { SmileOLetter } from '@/components/home/SmileOLetter';
import { TaglineEngraved } from '@/components/home/TaglineEngraved';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { useHasMounted } from '@/components/hero/hooks/useHasMounted';

const EASE = brandEasing.delight;
const EASE_OUT: [number, number, number, number] = [0, 0, 0.2, 1];

/** Warm ivory — luxury sunrise typography */
export const HERO_IVORY = '#FFF8EE';

/** Slower, Apple-like reveal */
const T = {
  eyebrowDelay: 0.35,
  eyebrowDuration: 0.85,
  pauseAfterWelcome: 0.3,
  letterDuration: 0.65,
  letterStagger: 0.055,
  pauseBeforeO: 0.18,
  junctionOExtraPause: 0.08,
  taglineDuration: 0.9,
  taglinePauseAfterTitle: 0.35,
} as const;

const KHILONA = ['K', 'H', 'I', 'L', 'O', 'N', 'A'] as const;
const JUNCTION = ['J', 'U', 'N', 'C', 'T', 'I', 'O', 'N'] as const;

const KHILONA_O_INDEX = 4;
const JUNCTION_O_INDEX = 6;

const headingClass =
  'font-display text-[clamp(2.25rem,11vw,3.25rem)] font-extrabold uppercase leading-[0.9] tracking-[-0.025em] sm:text-[clamp(2.75rem,9vw,3.5rem)] lg:text-[92px]';

function headingStart(): number {
  return T.eyebrowDelay + T.eyebrowDuration + T.pauseAfterWelcome;
}

function khilonaDelay(index: number): number {
  const base = headingStart() + index * T.letterStagger;
  return index >= KHILONA_O_INDEX ? base + T.pauseBeforeO : base;
}

function junctionBase(): number {
  const lastIndex = KHILONA.length - 1;
  return khilonaDelay(lastIndex) + T.letterDuration;
}

function junctionDelay(index: number): number {
  const base = junctionBase() + index * T.letterStagger;
  return index >= JUNCTION_O_INDEX ? base + T.junctionOExtraPause : base;
}

function taglineDelay(): number {
  const lastIndex = JUNCTION.length - 1;
  return junctionDelay(lastIndex) + T.letterDuration + T.taglinePauseAfterTitle;
}

function WelcomeInvitation({ animate }: { animate: boolean }) {
  const lineTransition = {
    duration: 0.75,
    delay: T.eyebrowDelay,
    ease: EASE,
  };

  const content = (
    <div className="flex flex-col items-center lg:items-start">
      <motion.span
        className="h-px w-16 origin-center bg-joy-500/80 sm:w-20 lg:w-24"
        initial={animate ? { scaleX: 0, opacity: 0.6 } : false}
        animate={animate ? { scaleX: 1, opacity: 1 } : undefined}
        transition={lineTransition}
        aria-hidden
      />
      <motion.p
        className="my-2.5 text-[10px] font-semibold uppercase tracking-[0.38em] text-joy-500 sm:text-[11px] lg:my-3 lg:text-xs"
        initial={animate ? { opacity: 0 } : false}
        animate={animate ? { opacity: 1 } : undefined}
        transition={{ duration: 0.6, delay: T.eyebrowDelay + 0.2, ease: EASE }}
      >
        Welcome to
      </motion.p>
      <motion.span
        className="h-px w-16 origin-center bg-joy-500/80 sm:w-20 lg:w-24"
        initial={animate ? { scaleX: 0, opacity: 0.6 } : false}
        animate={animate ? { scaleX: 1, opacity: 1 } : undefined}
        transition={{ ...lineTransition, delay: T.eyebrowDelay + 0.08 }}
        aria-hidden
      />
    </div>
  );

  if (!animate) {
    return content;
  }

  return <div className="text-center lg:text-left">{content}</div>;
}

type AnimatedLetterProps = {
  char: string;
  delay: number;
  animate: boolean;
};

function AnimatedLetter({ char, delay, animate }: AnimatedLetterProps) {
  if (!animate) {
    return <span>{char}</span>;
  }

  return (
    <motion.span
      className="inline-block"
      initial={{ opacity: 0, y: -28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: T.letterDuration, delay, ease: EASE_OUT }}
    >
      <motion.span
        className="inline-block"
        initial={{ scale: 1 }}
        animate={{ scale: [1, 0.97, 1] }}
        transition={{
          delay: delay + T.letterDuration,
          duration: 0.18,
          ease: EASE,
        }}
        style={{ transformOrigin: 'center bottom' }}
      >
        {char}
      </motion.span>
    </motion.span>
  );
}

function HeadingLetters({ animate }: { animate: boolean }) {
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
            <SmileOLetter
              key={`khilona-o-${index}`}
              landDelay={khilonaDelay(index)}
              signature
              animate={animate}
            />
          ) : (
            <AnimatedLetter
              key={`khilona-${char}-${index}`}
              char={char}
              delay={khilonaDelay(index)}
              animate={animate}
            />
          ),
        )}
      </span>
      <span className="hidden lg:inline" aria-hidden>
        {' '}
      </span>
      <span className="block lg:inline" aria-hidden>
        {JUNCTION.map((char, index) =>
          char === 'O' ? (
            <SmileOLetter
              key={`junction-o-${index}`}
              landDelay={junctionDelay(index)}
              animate={animate}
            />
          ) : (
            <AnimatedLetter
              key={`junction-${char}-${index}`}
              char={char}
              delay={junctionDelay(index)}
              animate={animate}
            />
          ),
        )}
      </span>
    </h1>
  );
}

export const HeroContent = memo(function HeroContent() {
  const mounted = useHasMounted();
  const reducedMotion = useReducedMotion();
  const shouldAnimate = mounted && reducedMotion === false;

  return (
    <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.content} layer="content" decorative={false} className="pointer-events-none">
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
            <WelcomeInvitation animate={shouldAnimate} />

            <div className="relative mt-8 sm:mt-10 lg:mt-12">
              {shouldAnimate ? (
                <HeadingLetters animate />
              ) : (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={mounted ? { opacity: 1 } : undefined}
                  transition={{ duration: 0.5, delay: T.eyebrowDelay, ease: EASE }}
                >
                  <HeadingLetters animate={false} />
                </motion.div>
              )}
            </div>

            <div className="relative mt-10 hidden lg:block">
              <TaglineEngraved animate={shouldAnimate} delay={taglineDelay()} />
            </div>
          </div>
        </div>

        <div
          className={[
            'absolute w-full px-4 sm:px-6 lg:hidden',
            'left-1/2 top-[clamp(42%,44vw,48%)] -translate-x-1/2',
          ].join(' ')}
        >
          <div className="flex justify-center">
            {shouldAnimate ? (
              <TaglineEngraved animate delay={taglineDelay()} architectural />
            ) : (
              <motion.div
                initial={{ opacity: 0 }}
                animate={mounted ? { opacity: 1 } : undefined}
                transition={{ duration: 0.5, delay: 0.45, ease: EASE }}
              >
                <TaglineEngraved animate={false} architectural />
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </HeroLayerShell>
  );
});
