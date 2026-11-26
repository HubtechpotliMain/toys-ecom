'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { STICKY_BAR_REM } from '@/components/checkout/CheckoutUI';

/**
 * Reserves document height for the fixed chrome pinned to the bottom of the
 * viewport, so the last lines of the footer are never stranded underneath it.
 *
 * Two bars can be present, and they stack rather than overlap:
 *
 *   bottom nav      3.5rem + safe-area   every route below lg, except
 *                                        product routes below md
 *   purchase CTA    4.25rem + safe-area  product routes below md (it takes
 *                                        the nav's place at the very bottom)
 *
 * The cart and checkout bars are the exception: they are `z-sticky` and opaque,
 * so they sit *over* the bottom nav rather than above it. What has to be
 * reserved there is the bar's own height (`STICKY_BAR_REM`), not the sum —
 * reserving both would leave a visible band of dead space under the footer.
 *
 * This has to live at document level, not on the page's own content: the footer
 * renders after the page, so padding on the page leaves the footer's final rows
 * — the phone number and the legal line — sitting behind the bar with no scroll
 * left to reveal them. That was live on /checkout and /cart: the bars are
 * ~4.75rem and only 3.5rem was reserved.
 *
 * Client-gated on purpose. Reading the path from `headers()` in SiteChrome
 * would opt every route in the application into dynamic rendering, which is
 * the exact trade this layout already decided against for the homepage chrome.
 */
/**
 * The bar height has to be a literal here — Tailwind cannot scan an
 * interpolated class name, so `h-[calc(${n}rem+...)]` would simply not be
 * generated. This keeps the literal honest against the component that draws
 * the bar, and fails loudly in development if the two ever disagree.
 */
if (process.env.NODE_ENV !== 'production' && STICKY_BAR_REM !== 4.75) {
  throw new Error(
    `BottomChromeSpacer reserves 4.75rem but StickyBar is ${STICKY_BAR_REM}rem. ` +
      'Update the h-[calc(...)] literals below to match.',
  );
}

export function BottomChromeSpacer() {
  const pathname = usePathname();
  const hasPurchaseBar = pathname?.startsWith('/products/') ?? false;
  // Checkout's bar is `sm:hidden`; the cart's runs all the way to `lg`. The
  // breakpoint each one disappears at is where the reservation drops back to
  // the bottom nav alone.
  const hasCheckoutBar = pathname?.startsWith('/checkout') ?? false;
  const hasCartBar = pathname === '/cart';

  const navOnly = 'h-[calc(3.5rem+env(safe-area-inset-bottom))]';

  return (
    <div
      aria-hidden="true"
      className={cn(
        'lg:hidden',
        // The nav applies the safe-area inset itself, so its real height is
        // 3.5rem + inset; reserve the inset here too or notched phones lose it.
        hasPurchaseBar && 'h-[calc(4.25rem+env(safe-area-inset-bottom))] md:h-[calc(3.5rem+env(safe-area-inset-bottom))]',
        hasCheckoutBar && 'h-[calc(4.75rem+env(safe-area-inset-bottom))] sm:h-[calc(3.5rem+env(safe-area-inset-bottom))]',
        hasCartBar && 'h-[calc(4.75rem+env(safe-area-inset-bottom))]',
        !hasPurchaseBar && !hasCheckoutBar && !hasCartBar && navOnly,
      )}
    />
  );
}
