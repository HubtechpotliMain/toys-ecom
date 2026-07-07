'use client';

import type { ProductPagePayload } from '@repo/types';
import { RecommendationCarousel } from '@/components/recommendations/RecommendationCarousel';

interface ProductRecommendationsProps {
  product: ProductPagePayload;
}

export function ProductRecommendations({ product }: ProductRecommendationsProps) {
  return (
    <div className="space-y-10">
      <RecommendationCarousel block="also_bought" productId={product.id} />
      <RecommendationCarousel block="frequently_bought_together" productId={product.id} />
      <RecommendationCarousel block="related" productId={product.id} />
      <RecommendationCarousel block="same_brand" productId={product.id} />
      <RecommendationCarousel block="recently_viewed" />
    </div>
  );
}
