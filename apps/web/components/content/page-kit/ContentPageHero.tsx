'use client';

import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

const ACCENT_BLOBS: Record<string, string> = {
  help: 'from-spark-400/50 via-sunrise-500/20 to-transparent',
  company: 'from-joy-500/30 via-spark-400/40 to-transparent',
  legal: 'from-trust-500/20 via-spark-400/30 to-transparent',
  gift: 'from-joy-600/25 via-spark-400/50 to-transparent',
  track: 'from-trust-600/20 via-spark-400/40 to-transparent',
  store: 'from-sunrise-500/30 via-spark-400/40 to-transparent',
};

interface ContentPageHeroProps {
  title: string;
  description: string;
  eyebrow?: string;
  accent?: keyof typeof ACCENT_BLOBS;
}

export function ContentPageHero({
  title,
  description,
  eyebrow,
  accent = 'help',
}: ContentPageHeroProps) {
  return (
    <section className="relative left-1/2 w-screen max-w-[100vw] -translate-x-1/2 overflow-hidden border-b border-border/50 bg-gradient-to-b from-[#FFF8DC] to-white">
      <div
        className={cn(
          'pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gradient-to-br blur-3xl',
          ACCENT_BLOBS[accent],
        )}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -bottom-20 left-10 h-56 w-56 rounded-full bg-spark-400/20 blur-3xl"
        aria-hidden
      />
      {/* Subtle track motif */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2 opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, #0B1220 0 14px, transparent 14px 24px)',
        }}
        aria-hidden
      />

      <div className="container relative z-[1] mx-auto px-4 py-14 md:py-20">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-3xl"
        >
          {eyebrow ? (
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#394150]">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="font-display text-4xl font-bold tracking-tight text-[#0B1220] md:text-5xl lg:text-6xl">
            {title}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#394150] md:text-lg">
            {description}
          </p>
        </motion.div>
      </div>
    </section>
  );
}
