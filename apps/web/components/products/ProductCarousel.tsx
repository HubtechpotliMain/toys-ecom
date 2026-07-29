'use client';

import { useMemo, useState } from 'react';
import { Carousel, CarouselItem } from '@repo/ui/carousel';
import { ProductQuickView } from '@repo/ui/patterns/product-quick-view';
import { ProductCard } from '@/components/products/ProductCard';
import type { ProductListItem } from '@repo/types';
import { formatPrice } from '@/lib/format';
import { trackRecommendationClick } from '@/hooks/use-recommendations';
import { cn } from '@/lib/utils';

interface ProductCarouselProps {
  products: ProductListItem[];
  fillFrom?: ProductListItem[][];
  recommendationBlock?: string;
  surface?: string;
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
      if (out.length >= 12) return out;
    }
  }

  // Prefer denser rails; if still short, return whatever we have
  void minItems;
  return out;
}

function slideBasisClass(count: number): string {
  // With few SKUs, widen slides so the rail doesn't look abandoned on desktop
  if (count <= 2) {
    return 'basis-[min(88vw,320px)] pl-2 sm:basis-[320px] md:basis-[340px] lg:basis-[360px]';
  }
  if (count <= 4) {
    return 'basis-[min(48vw,280px)] pl-2 sm:basis-[280px] md:basis-[290px] lg:basis-[300px]';
  }
  // 4 full + ~25% peek of 5th on 1440–1920
  return 'basis-[min(78vw,264px)] pl-2 sm:basis-[264px] md:basis-[268px] lg:basis-[270px] xl:basis-[270px]';
}

/**
 * Fixed-width slides sized for ~4 + peek when catalog is dense.
 * Sparse catalogs get wider tiles so empty gutter feels intentional, not broken.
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
  const basis = slideBasisClass(items.length);

  const onProductEngage = (product: ProductListItem, position: number) => {
    if (recommendationBlock) {
      trackRecommendationClick(recommendationBlock, product.id, position, surface);
    }
  };

  if (!items.length) return null;

  return (
    <>
      <Carousel
        key={items.map((p) => p.id).join('-').slice(0, 120)}
        showArrows={items.length > 3}
        ariaLabel="Products"
        opts={{ align: 'start', dragFree: false, containScroll: 'trimSnaps' }}
      >
        {items.map((product, i) => (
          <CarouselItem key={product.id} className={basis}>
            <div
              className={cn(
                'h-full w-full [&_article]:mx-0 [&_article]:max-w-none',
                items.length <= 2 ? 'max-w-[360px]' : 'max-w-[270px]',
              )}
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
