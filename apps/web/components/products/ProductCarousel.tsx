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

/**
 * Desktop shows ~4–5 cards with a peek of the next — empty right gutter feels unfinished.
 * Cards stretch to slide width so max-width centering doesn't leave dead space.
 */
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
      <Carousel showArrows ariaLabel="Products" className="-mx-1">
        {products.map((product, i) => (
          <CarouselItem
            key={product.id}
            className="basis-[78%] pl-3 sm:basis-[48%] md:basis-[40%] lg:basis-[30%] xl:basis-[22%] 2xl:basis-[19.5%]"
          >
            <div
              className="h-full w-full [&_article]:mx-0 [&_article]:max-w-none"
              onClickCapture={() => onProductEngage(product, i)}
              onKeyDownCapture={(e) => {
                if (e.key === 'Enter') onProductEngage(product, i);
              }}
            >
              <ProductCard
                product={product}
                priority={i < 4}
                showQuickView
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
