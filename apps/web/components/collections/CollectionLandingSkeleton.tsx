import { Skeleton } from '@repo/ui/skeleton';

/** Layout-matched skeleton for collection landing pages. */
export function CollectionLandingSkeleton() {
  return (
    <div className="container mx-auto px-4 py-8 sm:py-10 md:py-12" aria-busy="true" aria-live="polite">
      <div className="mb-6 flex flex-wrap items-center gap-2 md:mb-8">
        <Skeleton className="h-4 w-12" />
        <Skeleton className="h-3 w-3 rounded-full" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-3 w-3 rounded-full" />
        <Skeleton className="h-4 w-28" />
      </div>

      <div className="border-b border-border/40 pb-8 md:pb-10">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-4 h-10 w-64 max-w-full sm:w-80" />
        <Skeleton className="mt-4 h-5 w-full max-w-xl" />
        <Skeleton className="mt-2 h-5 w-3/4 max-w-lg" />
        <Skeleton className="mt-5 h-3 w-28" />
      </div>

      <div className="mt-10 space-y-10 md:mt-12 md:space-y-12">
        <div className="space-y-4">
          <Skeleton className="h-6 w-48" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="aspect-square w-full rounded-friendly" />
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4 border-y border-border/40 py-5 sm:flex-row sm:justify-between">
          <Skeleton className="h-10 w-full max-w-xs rounded-friendly" />
          <Skeleton className="h-10 w-40 rounded-friendly" />
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-3">
              <Skeleton className="aspect-square w-full rounded-friendly" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
