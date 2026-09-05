import { Skeleton } from '@repo/ui/skeleton';

/**
 * Suspense fallback shaped like the checkout itself (progress row, one step
 * card, action row, and the order summary column at lg) so the real content
 * lands without moving the page. The previous generic four-row skeleton was
 * ~280px tall against ~700px of real content, which measured as a 0.18 layout
 * shift on phones.
 */
export function CheckoutSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-3" role="status" aria-label="Loading checkout">
      <div className="space-y-6 lg:col-span-2">
        <Skeleton className="h-5 w-40 rounded" />
        <div className="flex gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-8 w-8 rounded-full" />
          ))}
        </div>
        <div className="space-y-4 rounded-friendly border border-border/60 bg-surface-snow p-6">
          <Skeleton className="h-6 w-48 rounded" />
          <Skeleton className="h-24 w-full rounded-friendly" />
          <Skeleton className="h-24 w-full rounded-friendly" />
          <Skeleton className="h-10 w-40 rounded-button" />
        </div>
        <Skeleton className="h-11 w-full rounded-button" />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-12 w-full rounded-friendly" />
        <div className="space-y-3 rounded-friendly border border-border/60 bg-surface-snow p-6">
          <Skeleton className="h-6 w-36 rounded" />
          <Skeleton className="h-10 w-full rounded-button" />
          <Skeleton className="h-4 w-full rounded" />
          <Skeleton className="h-4 w-full rounded" />
          <Skeleton className="h-4 w-2/3 rounded" />
          <Skeleton className="h-6 w-full rounded" />
        </div>
      </div>
    </div>
  );
}
