'use client';

import { useEffect, useState } from 'react';
import { ShoppingCart } from 'lucide-react';
import { Button } from '@repo/ui/button';
import type { ProductPagePayload } from '@repo/types';
import { useCart } from '@/hooks/use-cart';
import { formatPrice } from '@/lib/format';
import { getDisplayPrice } from './utils';

interface ProductStickyBarProps {
  product: ProductPagePayload;
  selectedVariantId: string;
}

export function ProductStickyBar({ product, selectedVariantId }: ProductStickyBarProps) {
  const { addItem, isAdding } = useCart();
  const [visible, setVisible] = useState(false);
  const variant = product.variants.find((v) => v.id === selectedVariantId);
  const { price } = getDisplayPrice(product, variant);

  useEffect(() => {
    const target = document.getElementById('product-buy-box');
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(!entry?.isIntersecting);
    }, { threshold: 0.1 });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  if (!visible || !variant?.inStock) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 p-3 shadow-lg backdrop-blur md:hidden">
      <div className="mx-auto flex max-w-lg items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{product.name}</p>
          <p className="text-lg font-bold text-primary">{formatPrice(price)}</p>
        </div>
        <Button className="min-h-11 shrink-0" onClick={() => addItem({ variantId: selectedVariantId, quantity: 1 })} disabled={isAdding}>
          <ShoppingCart className="mr-2 h-4 w-4" />
          Add to Cart
        </Button>
      </div>
    </div>
  );
}
