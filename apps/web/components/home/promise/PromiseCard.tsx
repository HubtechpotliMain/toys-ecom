'use client';

import Link from 'next/link';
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
}: {
  platform: PromisePlatform;
  index: number;
}) {
  const reduced = useReducedMotion() === true;

  const body = (
    <article
      className={cn(
        'group relative flex h-full w-[240px] shrink-0 snap-center flex-col',
        'rounded-2xl border border-black/[0.06] bg-surface-snow/90 p-5',
        'shadow-soft transition-[transform,box-shadow,border-color] duration-300 ease-out',
        'hover:border-spark-500/70 hover:shadow-lift motion-safe:hover:-translate-y-1.5',
        'focus-within:border-spark-500/70 focus-within:shadow-lift',
        'md:w-auto',
      )}
    >
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
        {platform.platform}
      </p>

      <span
        className={cn(
          'mt-4 flex h-12 w-12 items-center justify-center rounded-xl',
          'bg-surface-cream text-foreground',
          'transition-transform duration-300 ease-out group-hover:scale-105',
        )}
      >
        <PromisePlatformIcon id={platform.icon} className="h-7 w-7" />
      </span>

      <span
        className="relative mt-4 block h-3 overflow-hidden text-foreground/50 opacity-50 transition-opacity duration-300 group-hover:opacity-90"
        aria-hidden
      >
        <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-current" />
        <span className="absolute inset-x-0 top-[70%] h-px bg-current opacity-60" />
        <MiniTrain
          className={cn(
            'absolute top-0 h-3 w-7',
            reduced
              ? 'left-1'
              : '-left-8 transition-transform duration-500 ease-out group-hover:translate-x-[calc(100%+5.5rem)]',
          )}
        />
      </span>

      <h3 className="mt-3 font-display text-lg font-bold tracking-tight text-foreground">
        {platform.title}
      </h3>
      <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">
        {platform.description}
      </p>

      <Link
        href={platform.href}
        className={cn(
          'mt-4 inline-flex w-fit items-center gap-1 text-sm font-semibold text-foreground',
          'underline-offset-4 transition-colors hover:underline',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-2',
        )}
      >
        {platform.linkLabel}
        <span aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5">
          →
        </span>
      </Link>
    </article>
  );

  if (reduced) return body;

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.45, delay: index * 0.08, ease: 'easeOut' }}
      className="h-full"
    >
      {body}
    </motion.div>
  );
}
