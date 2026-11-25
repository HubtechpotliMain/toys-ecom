'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShoppingCart, Zap } from 'lucide-react';
import { Button } from '@repo/ui/button';
import type { PDPView } from '@repo/types';
import { useCart } from '@/hooks/use-cart';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { getDisplayPrice, variantInStock } from './utils';

interface ProductStickyBarProps {
  product: PDPView;
  selectedVariantId: string;
}

/**
 * The single mobile purchase bar.
 *
 * It carries only what the buy decision needs — price, saving, two actions.
 *
 * Two rules keep the bottom of the phone calm:
 *
 *  1. The bottom nav is hidden on product pages below md (MobileBottomNav), so
 *     this bar sits at the very bottom of the screen on its own, the way the
 *     big shopping apps do it. Three stacked bars — purchase, cookie notice,
 *     nav — used to eat a quarter of a 667px screen.
 *  2. It slides away while the buy box's own buttons (#pdp-primary-cta) are on
 *     screen, so the shopper never sees two Add to Cart / Buy Now pairs at
 *     once. It slides back the moment those buttons scroll out of view.
 *
 * Height ≈ 4.25rem + safe-area. BottomChromeSpacer and the cookie notice both
 * reserve exactly that on product routes — change one and the others follow.
 */
export function ProductStickyBar({ product, selectedVariantId }: ProductStickyBarProps) {
  const router = useRouter();
  const { addItem, isAdding } = useCart();
  const variant = product.variants.find((v) => v.id === selectedVariantId);
  const { price, compareAt, discount } = getDisplayPrice(product, variant);
  const inStock = variantInStock(variant);
  // A product with option axes but no resolved variant means the shopper has
  // not finished choosing — that is not "out of stock", and saying so would be
  // a lie about availability.
  const needsSelection = !selectedVariantId;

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

  const handleAdd = () => {
    if (!selectedVariantId) return;
    addItem({ variantId: selectedVariantId, quantity: 1 });
  };

  const handleBuyNow = () => {
    if (!selectedVariantId) return;
    router.push(`/checkout?buyNowVariantId=${selectedVariantId}&buyNowQuantity=1`);
  };

  const scrollToOptions = () =>
    document.getElementById('product-buy-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  const hidden = ctaInView;

  return (
    <div
      inert={hidden}
      aria-hidden={hidden || undefined}
      className={cn(
        'fixed inset-x-0 bottom-0 z-sticky rounded-t-2xl border-t border-surface-ink/10 bg-white px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-6px_20px_rgba(17,24,39,0.10)] transition-transform duration-300 ease-out motion-reduce:transition-none md:hidden',
        hidden ? 'translate-y-full' : 'translate-y-0',
      )}
    >
      <div className="mx-auto flex max-w-lg items-center gap-2.5">
        <div className="min-w-0 shrink-0">
          <p className="font-display text-[1.125rem] font-extrabold leading-none text-surface-ink">
            {formatPrice(price)}
          </p>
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
            className="h-12 flex-1 rounded-xl border-2 border-surface-ink/20 font-bold text-surface-ink"
            onClick={scrollToOptions}
          >
            Select options
          </Button>
        ) : inStock ? (
          <div className="flex min-w-0 flex-1 gap-2">
            <Button
              variant="outline"
              className="h-12 min-w-0 flex-1 rounded-xl border-2 border-surface-ink bg-white px-2 font-bold text-surface-ink"
              onClick={handleAdd}
              disabled={isAdding}
            >
              <ShoppingCart className="mr-1 h-4 w-4 shrink-0" aria-hidden />
              <span className="truncate">{isAdding ? 'Adding…' : 'Add to Cart'}</span>
            </Button>
            <Button
              className="h-12 min-w-0 flex-1 rounded-xl border-transparent bg-spark-500 px-2 font-bold text-surface-ink shadow-[0_8px_18px_-8px_rgba(184,148,0,0.9)] hover:bg-spark-400"
              onClick={handleBuyNow}
            >
              <Zap className="mr-1 h-4 w-4 shrink-0 fill-current" aria-hidden />
              <span className="truncate">Buy Now</span>
            </Button>
          </div>
        ) : (
          // The whole bar used to unmount when out of stock, taking the price
          // with it and leaving the page with no persistent state indicator.
          <Button variant="outline" className="h-12 flex-1 rounded-xl" disabled>
            Out of Stock
          </Button>
        )}
      </div>
    </div>
  );
}
