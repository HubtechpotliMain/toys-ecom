'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { PROMISE_JOURNEY } from './promise-data';

export function PromiseTimeline() {
  const reduced = useReducedMotion() === true;

  return (
    <div className="mt-14 md:mt-16" aria-label="Order journey">
      <p className="text-center text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
        Your order journey
      </p>

      <div className="relative mt-8">
        <span
          className="pointer-events-none absolute left-[8%] right-[8%] top-3.5 hidden h-[2px] bg-foreground/10 md:block"
          aria-hidden
        />
        <span
          className="pointer-events-none absolute left-[8%] right-[8%] top-[18px] hidden h-px bg-foreground/10 md:block"
          aria-hidden
        />

        <ol
          className={cn(
            'relative z-[1] flex gap-2 overflow-x-auto pb-2',
            'snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
            'md:overflow-visible md:justify-between md:gap-0 md:pb-0',
          )}
        >
          {PROMISE_JOURNEY.map((step, index) => {
            const isLast = index === PROMISE_JOURNEY.length - 1;
            const inner = (
              <>
                <span
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-full',
                    'border-2 border-foreground/15 bg-surface-snow text-[11px] font-bold text-foreground',
                    'shadow-soft',
                    isLast && 'border-spark-500 bg-spark-500',
                  )}
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="mt-3 max-w-[7.5rem] text-sm font-semibold leading-snug text-foreground">
                  {step.label}
                </span>
              </>
            );

            if (reduced) {
              return (
                <li
                  key={step.id}
                  className="relative flex w-[140px] shrink-0 snap-center flex-col items-center text-center md:w-auto md:flex-1"
                >
                  {inner}
                </li>
              );
            }

            return (
              <motion.li
                key={step.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.4, delay: index * 0.1, ease: 'easeOut' }}
                className="relative flex w-[140px] shrink-0 snap-center flex-col items-center text-center md:w-auto md:flex-1"
              >
                {inner}
              </motion.li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
