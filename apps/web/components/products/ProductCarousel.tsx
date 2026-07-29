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
  fillFrom?: ProductListItem[][];
  recommendationBlock?: string;
  surface?: string;
  minItems?: number;
}

function mergeUnique(
  primary: ProductListItem[],
  fillFrom: ProductListItem[][] = [],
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
  return out;
}

/**
 * Viewport-relative slides so the rail always reads as a continuing carousel.
 * Desktop target: 4 full cards + ~25% peek of the 5th (Apple-style).
 */
function slideBasisClass(count: number): string {
  if (count <= 1) {
    return '!pl-0 basis-full sm:basis-[min(100%,270px)]';
  }
  if (count === 2) {
    return 'pl-2 basis-[85%] sm:basis-[48%]';
  }
  if (count === 3) {
    return 'pl-2 basis-[78%] sm:basis-[46%] md:basis-[32%]';
  }
  if (count === 4) {
    // 3.25 visible on md, 4 + peek on lg
    return 'pl-2 basis-[78%] sm:basis-[46%] md:basis-[31%] lg:basis-[calc(100%/4.15)]';
  }
  // 4 + peek
  return 'pl-2 basis-[78%] sm:basis-[46%] md:basis-[31%] lg:basis-[calc(100%/4.25)] xl:basis-[calc(100%/4.25)]';
}

export function ProductCarousel({
  products,
  fillFrom = [],
  recommendationBlock,
  surface = 'carousel',
  minItems = 10,
}: ProductCarouselProps) {
  const [quickView, setQuickView] = useState<ProductListItem | null>(null);
  const items = useMemo(() => {
    const merged = mergeUnique(products, fillFrom);
    void minItems;
    return merged;
  }, [products, fillFrom, minItems]);
  const basis = slideBasisClass(items.length);

  const onProductEngage = (product: ProductListItem, position: number) => {
    if (recommendationBlock) {
      trackRecommendationClick(recommendationBlock, product.id, position, surface);
    }
  };

  if (!items.length) return null;

  return (
    <>
      {/* Bleed right so the peek card feels like content continues */}
      <div className="-mr-4 sm:-mr-4 md:-mr-6 lg:-mr-8">
        <Carousel
          key={items.map((p) => p.id).join('-').slice(0, 120)}
          showArrows={items.length > 3}
          ariaLabel="Products"
          opts={{ align: 'start', dragFree: false, containScroll: false }}
          className="pr-4 md:pr-6 lg:pr-8"
        >
          {items.map((product, i) => (
            <CarouselItem key={product.id} className={basis}>
              <div
                className="h-full w-full"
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
      </div>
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
