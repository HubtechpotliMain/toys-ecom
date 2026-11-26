'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { Button } from '@repo/ui/button';
import type { PDPView } from '@repo/types';
import { useCart } from '@/hooks/use-cart';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { getDisplayPrice, variantInStock } from './utils';
import { BOTTOM_OFFSET_VAR, useVariantInCart } from './purchase-state';

interface ProductStickyBarProps {
  product: PDPView;
  selectedVariantId: string;
  /** The quantity chosen in the buy box — the bar buys exactly that. */
  quantity: number;
}

/** Below md the bar is shown; from md the buy box is always near the fold. */
const PHONE_QUERY = '(max-width: 767.98px)';

/**
 * The single mobile purchase bar.
 *
 * It carries only what the buy decision needs — price, saving, two actions.
 *
 * Three rules keep the bottom of the phone calm:
 *
 *  1. The bottom nav is hidden on product pages below md (MobileBottomNav), so
 *     this bar sits at the very bottom of the screen on its own, the way the
 *     big shopping apps do it. Three stacked bars — purchase, cookie notice,
 *     nav — used to eat a quarter of a 667px screen.
 *  2. It slides away while the buy box's own buttons (#pdp-primary-cta) are on
 *     screen, so the shopper never sees two Add to Cart / Buy Now pairs at
 *     once, and slides back the moment those buttons scroll out of view.
 *  3. It publishes its live height as `--kj-bottom-chrome`, which the cookie
 *     notice and the toy guide use as their bottom offset — they always sit
 *     directly above the bar, follow it when it slides, and can never end up
 *     underneath it (where the notice used to be impossible to dismiss).
 *
 * BottomChromeSpacer reserves ≈4.25rem + safe-area at the foot of the document
 * on product routes so the footer's last lines clear the bar.
 */
export function ProductStickyBar({ product, selectedVariantId, quantity }: ProductStickyBarProps) {
  const router = useRouter();
  const { addItem, isAdding } = useCart();
  const variant = product.variants.find((v) => v.id === selectedVariantId);
  const { price, compareAt, discount } = getDisplayPrice(product, variant);
  const inStock = variantInStock(variant);
  const inCart = useVariantInCart(selectedVariantId);
  // A product with option axes but no resolved variant means the shopper has
  // not finished choosing — that is not "out of stock", and saying so would be
  // a lie about availability.
  const needsSelection = !selectedVariantId;
  const barRef = useRef<HTMLDivElement>(null);

  // Starts false so the bar is in the server HTML and visible on first paint:
  // on a phone the in-page buttons are almost always below the photo, i.e.
  // off screen, and a buy button must never be missing.
  const [ctaInView, setCtaInView] = useState(false);

  useEffect(() => {
    const el = document.getElementById('pdp-primary-cta');
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([entry]) => setCtaInView(Boolean(entry?.isIntersecting)),
      // Count the buttons as "visible" only once they clear the bar's own
      // height, so the two never overlap mid-scroll.
      { rootMargin: '0px 0px -72px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const hidden = ctaInView;

  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia(PHONE_QUERY);
    const publish = () => {
      if (!mq.matches) {
        root.style.removeProperty(BOTTOM_OFFSET_VAR);
        return;
      }
      // While hidden there is no nav and no bar on a phone product page: the
      // floating layers drop to the safe-area edge.
      const height = barRef.current?.offsetHeight ?? 0;
      root.style.setProperty(BOTTOM_OFFSET_VAR, hidden ? 'env(safe-area-inset-bottom)' : `${height}px`);
    };
    publish();
    mq.addEventListener('change', publish);
    return () => mq.removeEventListener('change', publish);
  }, [hidden]);

  // Leaving the product page must not strand the offset on the next route.
  useEffect(
    () => () => {
      document.documentElement.style.removeProperty(BOTTOM_OFFSET_VAR);
    },
    [],
  );

  const handleAdd = () => {
    if (!selectedVariantId) return;
    addItem({ variantId: selectedVariantId, quantity });
  };

  const handleBuyNow = () => {
    if (!selectedVariantId) return;
    router.push(`/checkout?buyNowVariantId=${selectedVariantId}&buyNowQuantity=${quantity}`);
  };

  const scrollToOptions = () =>
    document.getElementById('product-buy-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  return (
    <div
      ref={barRef}
      inert={hidden}
      aria-hidden={hidden || undefined}
      className={cn(
        'fixed inset-x-0 bottom-0 z-sticky border-t border-surface-ink/10 bg-white px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-2px_8px_rgba(17,24,39,0.06)] transition-transform duration-200 ease-out motion-reduce:transition-none md:hidden',
        hidden ? 'translate-y-full' : 'translate-y-0',
      )}
    >
      <div className="mx-auto flex max-w-lg items-center gap-2.5">
        <div className="min-w-0 shrink-0">
          <p className="font-display text-lg font-bold leading-none text-surface-ink">{formatPrice(price)}</p>
          {compareAt ? (
            <p className="mt-1 flex items-center gap-1 text-[0.6875rem] leading-none">
              <span className="text-surface-ink-muted line-through">{formatPrice(compareAt)}</span>
              {discount != null && discount > 0 ? (
                <span className="font-bold text-forest-600">{discount}% off</span>
              ) : null}
            </p>
          ) : null}
        </div>

        {needsSelection ? (
          <Button
            variant="outline"
            className="h-12 flex-1 rounded-lg border-2 border-surface-ink font-bold text-surface-ink"
            onClick={scrollToOptions}
          >
            Select options
          </Button>
        ) : inStock ? (
          <div className="flex min-w-0 flex-1 gap-2">
            {inCart ? (
              <Button
                asChild
                variant="outline"
                className="h-12 min-w-0 flex-1 rounded-lg border-2 border-forest-600 bg-white px-2 text-sm font-bold text-forest-600 hover:bg-forest-500/10 hover:text-forest-600"
              >
                <Link href="/cart">
                  <span className="truncate">Go to cart</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                </Link>
              </Button>
            ) : (
              // No cart icon here: beside the price on a 360px phone the icon
              // pushed the label to "Add to …". The words are the affordance.
              <Button
                variant="outline"
                className="h-12 min-w-0 flex-1 rounded-lg border-2 border-surface-ink bg-white px-2 text-sm font-bold text-surface-ink"
                onClick={handleAdd}
                disabled={isAdding}
              >
                <span className="truncate">{isAdding ? 'Adding…' : 'Add to Cart'}</span>
              </Button>
            )}
            <Button
              className="h-12 min-w-0 flex-1 rounded-lg border-transparent bg-spark-500 px-2 text-sm font-bold text-surface-ink hover:bg-spark-400"
              onClick={handleBuyNow}
            >
              <span className="truncate">Buy Now</span>
            </Button>
          </div>
        ) : (
          // The whole bar used to unmount when out of stock, taking the price
          // with it and leaving the page with no persistent state indicator.
          <Button variant="outline" className="h-12 flex-1 rounded-lg" disabled>
            Out of stock
          </Button>
        )}
      </div>
    </div>
  );
}
