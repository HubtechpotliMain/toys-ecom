'use client';

import { useState } from 'react';
import { Carousel, CarouselItem } from '@repo/ui/carousel';
import { ProductQuickView } from '@repo/ui/patterns/product-quick-view';
import { ProductCard } from '@/components/products/ProductCard';
import type { ProductListItem } from '@repo/types';
import { formatPrice } from '@/lib/format';

interface ProductCarouselProps {
  products: ProductListItem[];
}

export function ProductCarousel({ products }: ProductCarouselProps) {
  const [quickView, setQuickView] = useState<ProductListItem | null>(null);

  return (
    <>
      <Carousel showArrows ariaLabel="Products">
        {products.map((product, i) => (
          <CarouselItem key={product.id}>
            <ProductCard
              product={product}
              priority={i < 2}
              onQuickView={() => setQuickView(product)}
            />
          </CarouselItem>
        ))}
      </Carousel>
      {quickView && (
        <ProductQuickView
          open={!!quickView}
          onOpenChange={(open) => !open && setQuickView(null)}
          name={quickView.name}
          price={formatPrice(quickView.basePrice)}
          comparePrice={quickView.compareAtPrice ? formatPrice(quickView.compareAtPrice) : null}
          imageUrl={quickView.imageUrl}
          brandName={quickView.brandName}
          href={`/products/${quickView.slug}`}
        />
      )}
    </>
  );
}
