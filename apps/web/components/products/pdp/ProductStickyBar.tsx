'use client';

import { useRouter } from 'next/navigation';
import { ShoppingCart, Zap } from 'lucide-react';
import { Button } from '@repo/ui/button';
import type { PDPView } from '@repo/types';
import { useCart } from '@/hooks/use-cart';
import { formatPrice } from '@/lib/format';
import { getDisplayPrice, variantInStock } from './utils';

interface ProductStickyBarProps {
  product: PDPView;
  selectedVariantId: string;
}

/**
 * The single mobile purchase bar.
 *
 * It carries only what the buy decision needs — price, strike-through, two
 * actions. It used to repeat the product name next to them, information the
 * shopper already has from the page they are looking at, at the cost of half
 * the bar's width.
 *
 * Height budget: two fixed bars on a phone is a lot of a 667px viewport, so
 * this one is deliberately lean (h-11 controls, py-2 → ≈62px) and sits
 * directly ABOVE the bottom nav (h-14 + safe area) rather than over it. The
 * page reserves exactly this much in ProductPageLayout — change one and the
 * other must follow.
 */
export function ProductStickyBar({ product, selectedVariantId }: ProductStickyBarProps) {
  const router = useRouter();
  const { addItem, isAdding } = useCart();
  const variant = product.variants.find((v) => v.id === selectedVariantId);
  const { price, compareAt } = getDisplayPrice(product, variant);
  const inStock = variantInStock(variant);
  // A product with option axes but no resolved variant means the shopper has
  // not finished choosing — that is not "out of stock", and saying so would be
  // a lie about availability.
  const needsSelection = !selectedVariantId;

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

  return (
    <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-sticky border-t border-surface-ink/10 bg-white px-3 py-2 shadow-[0_-2px_12px_rgba(0,0,0,0.06)] md:hidden">
      <div className="mx-auto flex max-w-lg items-center gap-2.5">
        <div className="min-w-0 shrink-0">
          <p className="font-display text-[1.0625rem] font-bold leading-none text-surface-ink">
            {formatPrice(price)}
          </p>
          {compareAt ? (
            <p className="mt-0.5 text-[0.6875rem] leading-none text-surface-ink-muted line-through">
              {formatPrice(compareAt)}
            </p>
          ) : null}
        </div>

        {needsSelection ? (
          <Button
            variant="outline"
            className="h-11 flex-1 rounded-sm border-surface-ink/20 font-semibold text-surface-ink"
            onClick={scrollToOptions}
          >
            Select options
          </Button>
        ) : inStock ? (
          <div className="flex min-w-0 flex-1 gap-2">
            <Button
              variant="outline"
              className="h-11 min-w-0 flex-1 rounded-sm border-surface-ink/20 px-2 font-semibold text-surface-ink"
              onClick={handleAdd}
              disabled={isAdding}
            >
              <ShoppingCart className="mr-1.5 h-4 w-4 shrink-0" aria-hidden />
              <span className="truncate">{isAdding ? 'Adding…' : 'Add to Cart'}</span>
            </Button>
            <Button
              className="h-11 min-w-0 flex-1 rounded-sm border-transparent bg-spark-500 px-2 font-semibold text-surface-ink hover:bg-spark-600"
              onClick={handleBuyNow}
            >
              <Zap className="mr-1.5 h-4 w-4 shrink-0" aria-hidden />
              <span className="truncate">Buy Now</span>
            </Button>
          </div>
        ) : (
          // The whole bar used to unmount when out of stock, taking the price
          // with it and leaving the page with no persistent state indicator.
          <Button variant="outline" className="h-11 flex-1 rounded-sm" disabled>
            Out of Stock
          </Button>
        )}
      </div>
    </div>
  );
}
