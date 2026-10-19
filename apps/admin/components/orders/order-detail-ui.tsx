'use client';

import type { ReactNode } from 'react';
import { cn } from '@repo/ui/utils';

/**
 * The one card used across the order detail page: a slim titled header, then a
 * compact body. The generic Card used 24px padding and a 24px title, which is
 * what made the page feel airy and pushed useful facts below the fold.
 */
export function DetailCard({
  id,
  title,
  icon,
  action,
  children,
  className,
  bodyClassName,
}: {
  id?: string;
  title: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-title` : undefined}
      className={cn('scroll-mt-16 overflow-hidden rounded-2xl border border-black/[0.08] bg-card shadow-soft', className)}
    >
      <header className="flex min-h-[44px] items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-2">
        <h2 id={id ? `${id}-title` : undefined} className="flex items-center gap-2 text-[13px] font-semibold tracking-tight">
          {icon ? <span className="text-muted-foreground">{icon}</span> : null}
          {title}
        </h2>
        {action}
      </header>
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </section>
  );
}

/** Label/value pair for dense fact grids. */
export function Fact({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 min-w-0 truncate text-sm font-semibold">{children}</dd>
    </div>
  );
}
