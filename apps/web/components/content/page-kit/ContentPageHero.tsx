'use client';

import { motion } from 'framer-motion';
import { PremiumSurface, PREMIUM_THEME } from '@/components/content/premium-theme';

interface ContentPageHeroProps {
  title: string;
  description: string;
  eyebrow?: string;
}

export function ContentPageHero({ title, description, eyebrow }: ContentPageHeroProps) {
  return (
    <PremiumSurface
      variant="hero"
      className="relative left-1/2 w-screen max-w-[100vw] -translate-x-1/2 border-b border-black/5"
    >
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
            <p
              className="mb-3 text-xs font-semibold uppercase tracking-[0.18em]"
              style={{ color: PREMIUM_THEME.muted }}
            >
              {eyebrow}
            </p>
          ) : null}
          <h1
            className="font-display text-4xl font-bold tracking-tight md:text-5xl lg:text-6xl"
            style={{ color: PREMIUM_THEME.ink }}
          >
            {title}
          </h1>
          <p
            className="mt-4 max-w-2xl text-base leading-relaxed md:text-lg"
            style={{ color: PREMIUM_THEME.muted }}
          >
            {description}
          </p>
        </motion.div>
      </div>
    </PremiumSurface>
  );
}
