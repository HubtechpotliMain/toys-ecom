'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Check } from 'lucide-react';

/**
 * The success mark shown on the order-confirmation screen.
 *
 * Purely decorative. It is rendered by a page that is only ever reached after
 * the backend has already confirmed the order, so it reports a result rather
 * than predicting one — it has no knowledge of the payment at all.
 *
 * The stroke is drawn with SVG `pathLength`, and the particles are a dozen
 * absolutely-positioned spans, so the whole thing costs no new dependency and
 * no layout work. Everything is suppressed under `prefers-reduced-motion`.
 */

/** Deterministic so the burst is identical across server and client renders. */
const PARTICLES = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * Math.PI * 2;
  return {
    id: i,
    x: Math.cos(angle) * 56,
    y: Math.sin(angle) * 56,
    // Alternating brand accents, kept to two hues so it reads as a brand
    // flourish rather than a slot machine.
    tone: i % 2 === 0 ? 'bg-spark-400' : 'bg-joy-400',
    delay: 0.25 + (i % 4) * 0.03,
  };
});

export function OrderSuccessCelebration() {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return (
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 ring-1 ring-emerald-200">
        <Check className="h-10 w-10 text-emerald-600" strokeWidth={3} aria-hidden />
      </div>
    );
  }

  return (
    <div className="relative mx-auto h-20 w-20" aria-hidden>
      {PARTICLES.map(({ id, x, y, tone, delay }) => (
        <motion.span
          key={id}
          className={`absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full ${tone}`}
          initial={{ x: 0, y: 0, opacity: 0, scale: 0 }}
          animate={{ x, y, opacity: [0, 1, 0], scale: [0, 1, 0.4] }}
          transition={{ duration: 0.7, delay, ease: 'easeOut' }}
        />
      ))}

      <motion.div
        className="absolute inset-0 flex items-center justify-center rounded-full bg-emerald-50 ring-1 ring-emerald-200"
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      >
        <svg viewBox="0 0 48 48" className="h-10 w-10" fill="none">
          <motion.circle
            cx="24"
            cy="24"
            r="20"
            stroke="currentColor"
            strokeWidth="2.5"
            className="text-emerald-500/40"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.5, ease: 'easeInOut' }}
          />
          <motion.path
            d="M15 24.5 L21.5 31 L33 19"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-emerald-600"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.3, delay: 0.3, ease: 'easeOut' }}
          />
        </svg>
      </motion.div>
    </div>
  );
}
