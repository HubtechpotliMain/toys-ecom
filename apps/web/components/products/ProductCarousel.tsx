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
  recommendationBlock?: string;
  surface?: string;
}

/**
 * Fixed 272px slides → ~4 full cards + peek of the 5th on desktop.
 * Percentage bases were shrinking cards to ~220px and leaving a dead right gutter.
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
      <Carousel showArrows ariaLabel="Products">
        {products.map((product, i) => (
          <CarouselItem
            key={product.id}
            className="basis-[min(78vw,260px)] pl-3 sm:basis-[260px] md:basis-[268px] lg:basis-[272px] xl:basis-[280px]"
          >
            <div
              className="h-full w-full max-w-[280px] [&_article]:mx-0 [&_article]:max-w-none"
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
