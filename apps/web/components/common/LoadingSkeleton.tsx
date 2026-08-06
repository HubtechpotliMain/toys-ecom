import { Skeleton } from '@repo/ui/skeleton';

/** Matches Play Stage card: cream media · body · spark CTA baseline */
export function ProductCardSkeleton() {
  return (
    <div className="mx-auto flex h-full w-full flex-col overflow-hidden rounded-2xl border border-black/[0.06] bg-white shadow-[0_2px_8px_rgba(26,26,26,0.06)]">
      <Skeleton className="aspect-square w-full max-h-[140px] rounded-none bg-[#F5F1E8] sm:max-h-none sm:min-h-[180px]" />
      <div className="flex flex-1 flex-col gap-1 px-2.5 pt-2 sm:gap-1.5 sm:px-3.5">
        <Skeleton className="h-2.5 w-14" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="mt-1 h-5 w-20" />
        <Skeleton className="h-2.5 w-24" />
      </div>
      <div className="mt-auto p-2 sm:p-3">
        <Skeleton className="h-11 w-full rounded-lg bg-[#FFD400]/40" />
      </div>
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 items-stretch gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 lg:gap-5">
      {Array.from({ length: count }).map((_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}
