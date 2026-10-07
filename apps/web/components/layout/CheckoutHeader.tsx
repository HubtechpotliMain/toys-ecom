'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft, Lock } from 'lucide-react';
import { BrandLogoLink } from '@/components/common/BrandLogoLink';

/**
 * The header for /checkout only.
 *
 * Checkout deliberately drops search and the cart icon. On every other page
 * those are the point; here they are exits — a shopper two taps from paying who
 * lands in a search results page has to start the funnel again. Stripping them
 * is the settled pattern at Amazon, Flipkart and every payment page worth
 * copying, and the brief's own instruction was that search must not dominate
 * checkout.
 *
 * What is left is what a shopper actually needs at this moment: a way back, who
 * they are paying, and that it is secure. The logo keeps its link home, so the
 * way out exists — it is just no longer a one-tap accident.
 *
 * Nothing is removed anywhere else: `Header` renders this instead of the normal
 * rows only when the path is a checkout route.
 */
export function CheckoutHeader() {
  const router = useRouter();

  return (
    <header
      className="border-b border-border/70 bg-surface-snow pt-[env(safe-area-inset-top)]"
      aria-label="Checkout header"
    >
      <div className="container mx-auto flex h-14 items-center gap-2 px-3 lg:h-16 lg:px-mp-9">
        <button
          type="button"
          onClick={() => router.back()}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-surface-ink transition-colors hover:bg-surface-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 active:bg-surface-mist/80"
          aria-label="Go back"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </button>

        {/* Centred on phones, where there is nothing either side of it to
            balance against; left-aligned from lg, next to the back control. */}
        <div className="flex min-w-0 flex-1 justify-center lg:justify-start">
          <BrandLogoLink size="mobile" priority className="lg:hidden" />
          <BrandLogoLink size="desktop" priority className="hidden lg:block" />
        </div>

        <p className="flex shrink-0 items-center gap-1.5 pr-1 text-[12px] font-semibold text-surface-ink-muted lg:text-[13px]">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {/* The word alone on phones: "Secure checkout" at 360px competes
              with the logo for the row. */}
          <span className="lg:hidden">Secure</span>
          <span className="hidden lg:inline">Secure checkout</span>
        </p>
      </div>
    </header>
  );
}
