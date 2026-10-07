import { Skeleton } from '@repo/ui/skeleton';
import { Panel } from './primitives';

/**
 * Skeletons are shaped like the thing that replaces them, so the page does
 * not reflow when data lands. Every one carries `role="status"` once at the
 * top rather than per shimmer, so a screen reader announces "loading" a
 * single time.
 */

export function RowListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Panel>
      <div role="status" aria-label="Loading" className="divide-y divide-border/70">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex min-h-[3rem] items-center gap-3 px-4 py-3">
            <Skeleton className="h-[1.125rem] w-[1.125rem] rounded" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="ml-auto h-4 w-8" />
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function OrderListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <Panel>
      <div role="status" aria-label="Loading orders" className="divide-y divide-border/70">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex gap-3 p-4">
            <Skeleton className="h-14 w-14 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className="h-4 w-16 shrink-0" />
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading your account" className="space-y-8">
      <div className="flex items-center gap-3">
        <Skeleton className="h-12 w-12 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3 w-44" />
        </div>
      </div>
      <Skeleton className="h-16 w-full rounded-xl" />
      <OrderListSkeleton rows={2} />
      <RowListSkeleton rows={4} />
    </div>
  );
}
