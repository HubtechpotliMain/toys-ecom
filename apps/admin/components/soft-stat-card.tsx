import type { LucideIcon } from 'lucide-react';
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
          'rounded-[10px] border border-black/[0.04] bg-card p-5 shadow-soft',
          className,
        )}
      >
        <div className="mb-3 flex items-center justify-between">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-8 w-8 rounded-lg" />
        </div>
        <Skeleton className="h-9 w-20" />
        <Skeleton className="mt-2 h-3 w-16" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'rounded-[10px] border border-black/[0.04] bg-card p-5 shadow-soft transition-shadow hover:shadow-lift',
        className,
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{title}</p>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="text-3xl font-bold tracking-tight text-foreground">{value}</p>
      {(description || trend) && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          {trend && (
            <span
              className={cn(
                'mr-1.5 font-medium',
                trend.positive ? 'text-success' : 'text-destructive',
              )}
            >
              {trend.value}
            </span>
          )}
          {description}
        </p>
      )}
    </div>
  );
}
