'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { PromisePlatform } from './promise-data';
import { PromisePlatformIcon } from './PromiseIcons';

function MiniTrain({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 28 12" fill="none" aria-hidden>
      <rect x="1" y="2" width="16" height="7" rx="1.5" fill="currentColor" opacity="0.85" />
      <path d="M17 4h5l3 3v2H17V4z" fill="#FFD400" stroke="currentColor" strokeWidth="0.8" />
      <circle cx="6" cy="10" r="1.6" fill="currentColor" />
      <circle cx="13" cy="10" r="1.6" fill="currentColor" />
      <circle cx="22" cy="10" r="1.3" fill="currentColor" />
    </svg>
  );
}

export function PromiseCard({
  platform,
  index,
  className,
}: {
  platform: PromisePlatform;
  index: number;
  className?: string;
}) {
  const reduced = useReducedMotion() === true;

  const body = (
    <article
      className={cn(
        'group relative flex h-full min-h-0 w-[220px] shrink-0 snap-center flex-col',
        'rounded-2xl border border-black/[0.06] bg-surface-snow/95 px-4 py-4',
        'shadow-soft transition-[transform,box-shadow,border-color] duration-300 ease-out',
        'hover:border-spark-500/70 hover:shadow-lift motion-safe:hover:-translate-y-1',
        'md:w-auto md:min-h-[200px] md:max-h-[220px]',
      )}
    >
      <span
        className={cn(
          'flex h-10 w-10 items-center justify-center rounded-xl',
          'bg-surface-cream text-foreground',
          'transition-transform duration-300 ease-out motion-safe:group-hover:scale-105',
        )}
      >
        <PromisePlatformIcon id={platform.icon} className="h-6 w-6" />
      </span>

      <span
        className="relative mt-3 block h-2.5 overflow-hidden text-foreground/45 opacity-40 transition-opacity duration-300 group-hover:opacity-80"
        aria-hidden
      >
        <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-current" />
        <MiniTrain
          className={cn(
            'absolute top-0 h-2.5 w-6',
            reduced
              ? 'left-1'
              : '-left-7 transition-transform duration-500 ease-out group-hover:translate-x-[calc(100%+4.5rem)]',
          )}
        />
      </span>

      <h3 className="mt-2.5 font-display text-base font-bold tracking-tight text-foreground md:text-[1.05rem]">
        {platform.title}
      </h3>
      <p className="mt-1 text-sm leading-snug text-muted-foreground">{platform.description}</p>
    </article>
  );

  if (reduced) {
    return <div className={cn('h-full', className)}>{body}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.4, delay: index * 0.06, ease: 'easeOut' }}
      className={cn('h-full', className)}
    >
      {body}
    </motion.div>
  );
}
