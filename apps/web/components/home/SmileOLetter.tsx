'use client';

import { motion } from 'framer-motion';
import { brandEasing } from '@repo/config/tokens';
import { cn } from '@/lib/utils';

const EASE = brandEasing.delight;
const EASE_OUT: [number, number, number, number] = [0, 0, 0.2, 1];

export const SMILE_LAND_DURATION = 0.65;
const BOUNCE_DURATION = 0.18;

const FACE_GOLD = '#E8B82A';
const MASCOT_INK = 'hsl(var(--color-trust-900))';

type SmileOLetterProps = {
  className?: string;
  landDelay?: number;
  /** Khilona “O” — signature pause + one-time blink */
  signature?: boolean;
  animate?: boolean;
};

function MascotFace({
  animate,
  signature,
  landDelay = 0,
}: Pick<SmileOLetterProps, 'animate' | 'signature' | 'landDelay'>) {
  return (
    <svg
      viewBox="0 0 100 100"
      className="h-[0.82em] w-[0.82em] overflow-visible"
      aria-hidden
    >
      {/* Orange O ring */}
      <circle
        cx="50"
        cy="50"
        r="40"
        fill="none"
        stroke="hsl(var(--color-joy-500))"
        strokeOpacity={0.88}
        strokeWidth="12"
        strokeLinecap="round"
      />

      {/* Yellow toy face */}
      <circle cx="50" cy="51" r="22" fill={FACE_GOLD} />

      {/* Eyes */}
      <motion.g
        initial={animate ? { scaleY: 1 } : undefined}
        animate={animate && signature ? { scaleY: [1, 0.1, 1] } : undefined}
        transition={
          signature
            ? {
                delay: landDelay + SMILE_LAND_DURATION + BOUNCE_DURATION,
                duration: 0.14,
                ease: EASE,
                times: [0, 0.45, 1],
              }
            : undefined
        }
        style={{ transformOrigin: '50px 44px' }}
      >
        <circle cx="41" cy="44" r="2.6" fill={MASCOT_INK} opacity="0.82" />
        <circle cx="59" cy="44" r="2.6" fill={MASCOT_INK} opacity="0.82" />
      </motion.g>

      {/* Smile — gentle upward curve */}
      <path
        d="M 37 55.5 Q 50 65 63 55.5"
        fill="none"
        stroke={MASCOT_INK}
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.85"
      />
    </svg>
  );
}

export function SmileOLetter({
  className,
  landDelay = 0,
  signature = false,
  animate = true,
}: SmileOLetterProps) {
  const face = <MascotFace animate={animate} signature={signature} landDelay={landDelay} />;

  if (!animate) {
    return (
      <span className={cn('inline-block align-baseline -translate-y-[0.05em]', className)} aria-hidden>
        {face}
      </span>
    );
  }

  return (
    <motion.span
      className={cn('inline-block align-baseline -translate-y-[0.05em]', className)}
      aria-hidden
      initial={{ opacity: 0, y: -28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: SMILE_LAND_DURATION, delay: landDelay, ease: EASE_OUT }}
    >
      <motion.span
        className="inline-block"
        initial={{ scale: 1 }}
        animate={{ scale: [1, 0.97, 1] }}
        transition={{
          delay: landDelay + SMILE_LAND_DURATION,
          duration: BOUNCE_DURATION,
          ease: EASE,
        }}
        style={{ transformOrigin: 'center center' }}
      >
        {face}
      </motion.span>
    </motion.span>
  );
}
