import { Skeleton } from '@repo/ui/skeleton';

/** Matches Product Card V2 proportions (4:3 media + dense body) */
export function ProductCardSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[320px] overflow-hidden rounded-2xl border border-[rgba(15,23,42,0.05)] bg-[#fffdf8] shadow-sm">
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="space-y-1.5 p-3.5 pt-3">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="mt-1 h-6 w-24" />
        <Skeleton className="h-3 w-40" />
        <div className="flex gap-2 pt-2">
          <Skeleton className="h-11 flex-1 rounded-xl" />
          <Skeleton className="h-11 flex-1 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 xl:gap-6">
      {Array.from({ length: count }).map((_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}
