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
 * It used to repeat the product name (truncated to something like
 * "Diecast …") next to the price — information the shopper already has from
 * the page they are looking at, costing half the bar's width and squeezing
 * the two CTAs. The bar now carries only what the buy decision needs: price,
 * strike-through and the two actions.
 *
 * Sits directly ABOVE the mobile bottom nav (h-14 = 3.5rem + safe area) so
 * the two fixed bars stack — content → purchase bar → bottom nav — instead of
 * the purchase bar covering the nav. Only phones (<md) show both; the nav
 * owns the safe-area inset, so this bar doesn't re-add it.
 */
export function ProductStickyBar({ product, selectedVariantId }: ProductStickyBarProps) {
  const router = useRouter();
  const { addItem, isAdding } = useCart();
  const variant = product.variants.find((v) => v.id === selectedVariantId);
  const { price, compareAt } = getDisplayPrice(product, variant);
  const inStock = variantInStock(variant);

  const handleAdd = () => {
    addItem({ variantId: selectedVariantId, quantity: 1 });
  };

  const handleBuyNow = () => {
    router.push(`/checkout?buyNowVariantId=${selectedVariantId}&buyNowQuantity=1`);
  };

  return (
    <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-sticky border-t border-surface-ink/10 bg-white px-3 py-2.5 shadow-[0_-2px_12px_rgba(0,0,0,0.08)] md:hidden">
      <div className="mx-auto flex max-w-lg items-center gap-2.5">
        <div className="min-w-0 shrink-0">
          <p className="font-display text-lg font-bold leading-none text-surface-ink">
            {formatPrice(price)}
          </p>
          {compareAt ? (
            <p className="mt-0.5 text-xs leading-none text-surface-ink-muted line-through">
              {formatPrice(compareAt)}
            </p>
          ) : null}
        </div>

        {inStock ? (
          <div className="flex min-w-0 flex-1 gap-2">
            <Button
              variant="outline"
              className="h-12 min-w-0 flex-1 rounded-sm border-surface-ink/20 px-2 font-semibold text-surface-ink"
              onClick={handleAdd}
              disabled={isAdding || !selectedVariantId}
            >
              <ShoppingCart className="mr-1.5 h-4 w-4 shrink-0" aria-hidden />
              <span className="truncate">{isAdding ? 'Adding…' : 'Add to Cart'}</span>
            </Button>
            <Button
              className="h-12 min-w-0 flex-1 rounded-sm border-transparent bg-spark-500 px-2 font-semibold text-surface-ink hover:bg-spark-600"
              onClick={handleBuyNow}
              disabled={!selectedVariantId}
            >
              <Zap className="mr-1.5 h-4 w-4 shrink-0" aria-hidden />
              <span className="truncate">Buy Now</span>
            </Button>
          </div>
        ) : (
          // Previously the whole bar unmounted when out of stock, so the price
          // disappeared too and the page had no persistent state indicator.
          <Button variant="outline" className="h-12 flex-1 rounded-sm" disabled>
            Out of Stock
          </Button>
        )}
      </div>
    </div>
  );
}
