'use client';

import { useMemo, useState } from 'react';
import { Carousel, CarouselItem } from '@repo/ui/carousel';
import { ProductQuickView } from '@repo/ui/patterns/product-quick-view';
import { ProductCard } from '@/components/products/ProductCard';
import type { ProductListItem } from '@repo/types';
import { formatPrice } from '@/lib/format';
import { trackRecommendationClick } from '@/hooks/use-recommendations';

interface ProductCarouselProps {
  products: ProductListItem[];
  /** Extra lists used to pad the rail when featured count is low */
  fillFrom?: ProductListItem[][];
  recommendationBlock?: string;
  surface?: string;
  /** Target unique products so 4–5 cards + peek can show */
  minItems?: number;
}

function mergeUnique(
  primary: ProductListItem[],
  fillFrom: ProductListItem[][] = [],
  minItems = 10,
): ProductListItem[] {
  const seen = new Set<string>();
  const out: ProductListItem[] = [];

  for (const list of [primary, ...fillFrom]) {
    for (const product of list) {
      if (seen.has(product.id)) continue;
      seen.add(product.id);
      out.push(product);
      if (out.length >= Math.max(minItems, primary.length)) {
        /* keep going until we hit a comfortable rail length */
      }
      if (out.length >= 12) return out;
    }
  }
  return out;
}

/**
 * Fixed ~268px slides → 4 full + peek on 1440–1920 desktop.
 * Pads from fallback lists so a thin featured set doesn't leave a blank rail.
 */
export function ProductCarousel({
  products,
  fillFrom = [],
  recommendationBlock,
  surface = 'carousel',
  minItems = 10,
}: ProductCarouselProps) {
  const [quickView, setQuickView] = useState<ProductListItem | null>(null);
  const items = useMemo(
    () => mergeUnique(products, fillFrom, minItems),
    [products, fillFrom, minItems],
  );

  const onProductEngage = (product: ProductListItem, position: number) => {
    if (recommendationBlock) {
      trackRecommendationClick(recommendationBlock, product.id, position, surface);
    }
  };

  if (!items.length) return null;

  return (
    <>
      <Carousel
        showArrows
        ariaLabel="Products"
        opts={{ align: 'start', dragFree: false, containScroll: 'trimSnaps' }}
        className="product-rail-carousel"
      >
        {items.map((product, i) => (
          <CarouselItem
            key={product.id}
            className="basis-[min(78vw,264px)] pl-2 sm:basis-[264px] md:basis-[268px] lg:basis-[268px] xl:basis-[270px]"
          >
            <div
              className="h-full w-full max-w-[270px] [&_article]:mx-0 [&_article]:max-w-none"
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
