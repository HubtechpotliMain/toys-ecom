import { Skeleton } from '@repo/ui/skeleton';

/**
 * Generic pulsing-skeleton fallback for small/medium widgets (lists, cards, form sections)
 * that previously showed a bare "Loading..." string. Not meant for full-page or grid loads —
 * those get a bespoke skeleton shaped to their actual layout (see ProductGridSkeleton etc.).
 */
export function LoadingRows({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={className ?? 'space-y-3'} role="status" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-14 w-full rounded-friendly" />
      ))}
    </div>
  );
}
