import type { LucideIcon } from 'lucide-react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { Skeleton } from '@repo/ui/skeleton';
import { cn } from '@repo/ui/utils';

export interface SoftStatCardProps {
  title: string;
  value: string | number;
  description?: string;
  icon: LucideIcon;
  trend?: { value: string; positive: boolean };
  loading?: boolean;
  className?: string;
}

export function SoftStatCard({
  title,
  value,
  description,
  icon: Icon,
  trend,
  loading,
  className,
}: SoftStatCardProps) {
  if (loading) {
    return (
      <div
        className={cn(
          'rounded-[12px] border border-black/[0.05] bg-card p-5 shadow-soft',
          className,
        )}
      >
        <div className="mb-3 flex items-center justify-between">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-9 w-9 rounded-[10px]" />
        </div>
        <Skeleton className="h-8 w-24" />
        <Skeleton className="mt-2.5 h-3 w-20" />
      </div>
    );
  }

  const TrendIcon = trend?.positive ? TrendingUp : TrendingDown;

  return (
    <div
      className={cn(
        'group rounded-[12px] border border-black/[0.05] bg-card p-5 shadow-soft transition-shadow hover:shadow-lift',
        className,
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{title}</p>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-muted text-muted-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="text-[28px] font-bold leading-none tracking-tight text-foreground">{value}</p>
      {(description || trend) && (
        <div className="mt-2.5 flex items-center gap-1.5 text-xs">
          {trend && (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-semibold',
                trend.positive
                  ? 'bg-success/10 text-success'
                  : 'bg-destructive/10 text-destructive',
              )}
            >
              <TrendIcon className="h-3 w-3" />
              {trend.value}
            </span>
          )}
          {description && <span className="truncate text-muted-foreground">{description}</span>}
        </div>
      )}
    </div>
  );
}
