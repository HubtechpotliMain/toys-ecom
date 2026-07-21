'use client';

import { useState } from 'react';
import { Carousel, CarouselItem } from '@repo/ui/carousel';
import { ProductQuickView } from '@repo/ui/patterns/product-quick-view';
import { ProductCard } from '@/components/products/ProductCard';
import type { ProductListItem } from '@repo/types';
import { formatPrice } from '@/lib/format';
import { trackRecommendationClick } from '@/hooks/use-recommendations';

interface ProductCarouselProps {
  products: ProductListItem[];
  /** CX recommendation block for click analytics */
  recommendationBlock?: string;
  surface?: string;
}

export function ProductCarousel({
  products,
  recommendationBlock,
  surface = 'carousel',
}: ProductCarouselProps) {
  const [quickView, setQuickView] = useState<ProductListItem | null>(null);

  const onProductEngage = (product: ProductListItem, position: number) => {
    if (recommendationBlock) {
      trackRecommendationClick(recommendationBlock, product.id, position, surface);
    }
  };

  return (
    <>
      <Carousel showArrows ariaLabel="Products">
        {products.map((product, i) => (
          <CarouselItem key={product.id}>
            <div
              onClickCapture={() => onProductEngage(product, i)}
              onKeyDownCapture={(e) => {
                if (e.key === 'Enter') onProductEngage(product, i);
              }}
            >
              <ProductCard
                product={product}
                priority={i < 2}
                onQuickView={() => {
                  onProductEngage(product, i);
                  setQuickView(product);
                }}
              />
            </div>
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
