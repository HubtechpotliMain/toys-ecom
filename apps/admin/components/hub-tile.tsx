import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Skeleton } from '@repo/ui/skeleton';
import { cn } from '@repo/ui/utils';

export interface HubTileProps {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  href: string;
  loading?: boolean;
  className?: string;
}

/**
 * Clickable metric tile for a section landing page.
 *
 * The hub pages each rendered a `Card` whose only affordance was a small
 * "Manage →" text link in the corner, so the obvious click target — the card
 * itself — did nothing. The whole tile is now the link.
 */
export function HubTile({
  label,
  value,
  hint,
  icon: Icon,
  href,
  loading,
  className,
}: HubTileProps) {
  return (
    <Link
      href={href}
      className={cn(
        'group relative flex flex-col rounded-[12px] border border-black/[0.05] bg-card p-5 shadow-soft transition-all hover:border-primary/30 hover:shadow-lift',
        className,
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-muted text-muted-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
          <Icon className="h-4 w-4" />
        </span>
      </div>

      {loading ? (
        <Skeleton className="h-8 w-20" />
      ) : (
        <p className="text-[28px] font-bold leading-none tracking-tight text-foreground">{value}</p>
      )}

      <div className="mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className="truncate">{hint ?? 'Open'}</span>
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </div>
    </Link>
  );
}

/** Responsive grid for `HubTile`s — four across on a desktop console. */
export function HubTileGrid({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-6 grid grid-cols-4 gap-4', className)}>{children}</div>
  );
}
