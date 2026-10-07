import { Skeleton } from '@repo/ui/skeleton';

/**
 * Suspense fallback shaped like the checkout itself — the step heading, the
 * four-segment progress rail, one section band and the summary row — so the
 * real content lands without moving the page.
 *
 * The proportions matter as much as the pieces: a fallback shorter than the
 * content it stands in for is measured as layout shift, which is what the
 * previous generic four-row version cost (~0.18 CLS on phones).
 */
export function CheckoutSkeleton() {
  return (
    <div className="grid gap-5 sm:gap-6 lg:grid-cols-5 lg:gap-8" role="status" aria-label="Loading checkout">
      <div className="space-y-5 lg:col-span-3">
        <div className="space-y-3">
          <Skeleton className="h-4 w-36 rounded" />
          <Skeleton className="h-7 w-32 rounded" />
          <div className="flex gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-1 flex-1 rounded-full" />
            ))}
          </div>
        </div>

        <div className="-mx-4 space-y-4 border-y border-border/70 bg-surface-snow p-4 sm:mx-0 sm:rounded-friendly sm:border">
          <Skeleton className="h-5 w-40 rounded" />
          <Skeleton className="h-16 w-full rounded" />
          <Skeleton className="h-16 w-full rounded" />
          <Skeleton className="h-5 w-44 rounded" />
        </div>
      </div>

      <div className="lg:col-span-2">
        <div className="-mx-4 flex items-center justify-between gap-3 border-y border-border/70 bg-surface-snow p-4 sm:mx-0 sm:rounded-friendly sm:border">
          <Skeleton className="h-5 w-32 rounded" />
          <Skeleton className="h-6 w-20 rounded" />
        </div>
      </div>
    </div>
  );
}
