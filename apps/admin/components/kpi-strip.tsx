import type { ReactNode } from 'react';
import Link from 'next/link';
import { Skeleton } from '@repo/ui/skeleton';
import { cn } from '@repo/ui/utils';

export type KpiTone = 'default' | 'success' | 'warning' | 'danger' | 'info';

const TONE_CLASS: Record<KpiTone, string> = {
  default: 'text-foreground',
  success: 'text-emerald-600',
  warning: 'text-amber-600',
  danger: 'text-red-600',
  info: 'text-sky-600',
};

export interface KpiItem {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: KpiTone;
  href?: string;
}

export interface KpiStripProps {
  items: KpiItem[];
  loading?: boolean;
  className?: string;
}

/**
 * Dense row of headline numbers for a list page.
 *
 * List pages previously each built their own row of full `Card`s, which spent
 * ~120px of vertical space on seven two-word labels and pushed the table —
 * the thing the operator actually came for — below the fold. This packs the
 * same numbers into a single bordered strip.
 */
export function KpiStrip({ items, loading, className }: KpiStripProps) {
  return (
    <div
      className={cn(
        'mb-6 grid grid-cols-2 overflow-hidden rounded-[12px] border border-black/[0.06] bg-card shadow-soft [&>*]:-ml-px [&>*]:-mt-px',
        'sm:grid-cols-3 md:grid-cols-4 lg:[grid-template-columns:repeat(var(--kpi-cols),minmax(0,1fr))]',
        className,
      )}
      // One column per item only from `lg` up. Below that, seven columns on a
      // 390px phone gave each number ~40px, so "₹1,23,456" wrapped to four
      // lines or clipped; two columns on a phone and four on a tablet keep
      // every figure readable without the strip scrolling sideways.
      style={{
        ['--kpi-cols' as string]: String(Math.max(items.length, 1)),
      }}
    >
      {items.map((item, i) => {
        const body = (
          <>
            <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {item.label}
            </p>
            {loading ? (
              <Skeleton className="mt-2 h-7 w-20" />
            ) : (
              <p
                className={cn(
                  'mt-1.5 text-2xl font-bold leading-none tracking-tight',
                  TONE_CLASS[item.tone ?? 'default'],
                )}
              >
                {item.value}
              </p>
            )}
            {item.hint && (
              <p className="mt-1.5 truncate text-xs text-muted-foreground">{item.hint}</p>
            )}
          </>
        );

        // Every cell carries its own top/left rule and the grid is nudged up
        // and left by one pixel inside the rounded, overflow-hidden container,
        // so the separators stay correct once the strip wraps onto several
        // rows (an `i > 0` left border only works on a single row).
        const cellClass = cn(
          'min-w-0 border-l border-t border-black/[0.06] px-4 py-3.5 sm:px-5 sm:py-4',
          item.href && 'transition-colors hover:bg-muted/50',
        );

        return item.href ? (
          <Link key={item.label} href={item.href} className={cn(cellClass, 'block')}>
            {body}
          </Link>
        ) : (
          <div key={item.label} className={cellClass}>
            {body}
          </div>
        );
      })}
    </div>
  );
}
