import { ProductGridSkeleton } from '@/components/products/card/ProductCardSkeleton';
import { Skeleton } from '@repo/ui/skeleton';

/**
 * Route-level loading boundary for the shop group.
 *
 * Category, search, collection and brand listings read search params, so they
 * render on demand and their RSC payload arrives only after the API calls
 * behind them. Without a boundary here the App Router had nothing to paint
 * while that ran: a tap on a category left the previous page frozen for the
 * full round-trip (measured 1.7s+ live). This paints the listing shape
 * immediately; the real content streams in over it.
 */
export default function ShopLoading() {
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-4 sm:px-6" aria-busy="true" aria-live="polite">
      <Skeleton className="mb-4 h-4 w-48" />
      <Skeleton className="mb-2 h-8 w-64" />
      <Skeleton className="mb-6 h-4 w-96 max-w-full" />
      <div className="mb-4 flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-28 shrink-0 rounded-full" />
        ))}
      </div>
      <ProductGridSkeleton count={8} />
    </div>
  );
}
