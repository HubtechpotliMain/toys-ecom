'use client';

import { memo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { JourneyHeader } from '@/components/home/journey/JourneyHeader';
import { JourneyGrid } from '@/components/home/journey/JourneyGrid';
import { cn } from '@/lib/utils';
import styles from '@/components/home/journey/journey-section.module.css';

const REVEAL = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.7, ease: 'easeOut' as const },
};

export const JourneySection = memo(function JourneySection() {
  const reducedMotion = useReducedMotion() === true;

  const content = (
    <div className="container mx-auto px-4">
      <JourneyHeader />
      <JourneyGrid />
    </div>
  );

  return (
    <section
      aria-labelledby="choose-your-journey-heading"
      className={cn(
        styles.section,
        /* Mobile → tablet → desktop breathing room */
        'pt-16 pb-14 md:pt-24 md:pb-[72px] lg:pt-[140px] lg:pb-20',
      )}
    >
      {reducedMotion ? (
        content
      ) : (
        <motion.div
          initial={REVEAL.initial}
          whileInView={REVEAL.animate}
          viewport={{ once: true, amount: 0.25 }}
          transition={REVEAL.transition}
        >
          {content}
        </motion.div>
      )}
    </section>
  );
});
