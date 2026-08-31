'use client';

import { useEffect, useState } from 'react';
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

export function ProductStickyBar({ product, selectedVariantId }: ProductStickyBarProps) {
  const router = useRouter();
  const { addItem, isAdding } = useCart();
  const [visible, setVisible] = useState(false);
  const variant = product.variants.find((v) => v.id === selectedVariantId);
  const { price } = getDisplayPrice(product, variant);

  useEffect(() => {
    const target = document.getElementById('product-buy-box');
    if (!target) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(!entry?.isIntersecting);
      },
      { threshold: 0.1 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  if (!visible || !variantInStock(variant)) return null;

  const handleAdd = () => {
    addItem({ variantId: selectedVariantId, quantity: 1 });
  };

  const handleBuyNow = () => {
    addItem({ variantId: selectedVariantId, quantity: 1 });
    router.push('/checkout');
  };

  // Sits directly ABOVE the mobile bottom nav (h-14 = 3.5rem + safe area) so the
  // two fixed bars stack — content → purchase bar → bottom nav — instead of the
  // purchase bar covering the nav. Only phones (<md) show both; the nav owns the
  // safe-area inset, so this bar doesn't re-add it.
  return (
    <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-sticky border-t bg-background/95 p-3 shadow-lg backdrop-blur md:hidden">
      <div className="mx-auto flex max-w-lg items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{product.general.name}</p>
          <p className="text-lg font-bold text-primary">{formatPrice(price)}</p>
        </div>
        <Button
          className="min-h-12 shrink-0 border-joy-600 text-joy-700 hover:bg-joy-50"
          variant="outline"
          onClick={handleAdd}
          disabled={isAdding}
        >
          <ShoppingCart className="mr-1.5 h-4 w-4" aria-hidden />
          Add to Cart
        </Button>
        <Button
          className="min-h-12 shrink-0 border-transparent bg-spark-400 text-surface-ink hover:bg-spark-500"
          onClick={handleBuyNow}
          disabled={isAdding}
        >
          <Zap className="mr-1.5 h-4 w-4" aria-hidden />
          Buy Now
        </Button>
      </div>
    </div>
  );
}
