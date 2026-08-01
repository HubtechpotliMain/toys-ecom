'use client';

import type { CSSProperties } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { PromisePlatform } from './promise-data';
import { PromisePlatformIcon } from './PromiseIcons';

function MiniTrain({ className, color }: { className?: string; color: string }) {
  return (
    <svg className={className} viewBox="0 0 28 12" fill="none" aria-hidden>
      <rect x="1" y="2" width="16" height="7" rx="1.5" fill="currentColor" opacity="0.9" />
      <path d="M17 4h5l3 3v2H17V4z" fill={color} stroke="currentColor" strokeWidth="0.8" />
      <circle cx="6" cy="10" r="1.6" fill="currentColor" />
      <circle cx="13" cy="10" r="1.6" fill="currentColor" />
      <circle cx="22" cy="10" r="1.3" fill="currentColor" />
    </svg>
  );
}

export function PromiseCard({
  platform,
  index,
  layout = 'desktop',
  className,
}: {
  platform: PromisePlatform;
  index: number;
  layout?: 'desktop' | 'mobile';
  className?: string;
}) {
  const reduced = useReducedMotion() === true;
  const { accent } = platform;
  const isMobile = layout === 'mobile';

  const body = (
    <article
      className={cn(
        'group relative flex flex-col overflow-hidden',
        'rounded-[18px] border border-black/[0.05] bg-white',
        'shadow-soft transition-[transform,box-shadow] duration-300 ease-out',
        'motion-safe:hover:-translate-y-1.5 motion-safe:hover:shadow-[0_10px_28px_-8px_var(--promise-glow),0_4px_12px_-2px_rgba(26,26,26,0.08)]',
        isMobile ? 'w-full px-4 py-3.5' : 'h-[162px] w-full min-w-0 px-3 py-3 lg:px-3.5',
      )}
      style={{ '--promise-glow': accent.glow } as CSSProperties}
    >
      <span
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ backgroundColor: accent.solid }}
        aria-hidden
      />

      <span
        className="pointer-events-none absolute inset-x-2 top-1 h-3 overflow-hidden opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        aria-hidden
      >
        <MiniTrain
          color={accent.solid}
          className={cn(
            'absolute top-0 h-3 w-6 text-foreground/70',
            reduced
              ? 'left-1'
              : '-left-8 transition-transform duration-500 ease-out group-hover:translate-x-[calc(100%+5.5rem)]',
          )}
        />
      </span>

      <p
        className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.14em]"
        style={{ color: accent.solid }}
      >
        {platform.station}
      </p>

      <div className="mt-1.5 flex items-start gap-2">
        <span
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
            'transition-transform duration-300 ease-out',
            'motion-safe:group-hover:rotate-[6deg]',
          )}
          style={{ backgroundColor: accent.soft }}
        >
          <PromisePlatformIcon id={platform.icon} accent={accent.solid} className="h-6 w-6" />
        </span>

        <h3 className="min-w-0 font-display text-[0.92rem] font-bold leading-[1.12] tracking-tight text-foreground lg:text-[0.95rem]">
          <span className="block">{platform.titleLine1}</span>
          <span className="block">{platform.titleLine2}</span>
        </h3>
      </div>

      <p className="mt-1.5 text-[11.5px] leading-snug text-muted-foreground line-clamp-2 lg:text-[12px]">
        {platform.description}
      </p>

      <ul className="mt-auto flex flex-wrap gap-x-2.5 gap-y-0.5 pt-1.5">
        {platform.checks.map((check) => (
          <li
            key={check}
            className="flex items-center gap-1 text-[10px] font-medium text-foreground/75"
          >
            <span
              className="inline-flex h-3 w-3 shrink-0 items-center justify-center rounded-full text-[8px] font-bold leading-none text-white"
              style={{ backgroundColor: accent.solid }}
              aria-hidden
            >
              ✓
            </span>
            {check}
          </li>
        ))}
      </ul>
    </article>
  );

  if (reduced) {
    return <div className={cn(className)}>{body}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: isMobile ? 12 : 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.4, delay: index * 0.05, ease: 'easeOut' }}
      className={cn(className)}
    >
      {body}
    </motion.div>
  );
}

export function PromiseRailConnector({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'relative hidden h-[162px] w-2.5 shrink-0 items-center lg:flex xl:w-3.5',
        className,
      )}
      aria-hidden
    >
      <div
        className="w-full"
        style={{
          height: 2,
          backgroundImage:
            'repeating-linear-gradient(90deg, rgba(11,18,32,0.22) 0 3px, transparent 3px 7px)',
        }}
      />
      <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground/25" />
    </div>
  );
}

export function PromiseVerticalRail({ className }: { className?: string }) {
  return (
    <div className={cn('relative flex h-6 justify-center', className)} aria-hidden>
      <div
        className="h-full w-[2px]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(180deg, rgba(11,18,32,0.22) 0 3px, transparent 3px 7px)',
        }}
      />
      <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground/20" />
    </div>
  );
}
