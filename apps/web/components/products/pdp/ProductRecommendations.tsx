'use client';

import type { PDPView } from '@repo/types';
import { RecommendationCarousel } from '@/components/recommendations/RecommendationCarousel';

interface ProductRecommendationsProps {
  product: PDPView;
}

export function ProductRecommendations({ product }: ProductRecommendationsProps) {
  return (
    <div className="space-y-10">
      <RecommendationCarousel block="related" productId={product.id} title="You may also like" />
      <RecommendationCarousel block="also_bought" productId={product.id} title="Customers also bought" />
      <RecommendationCarousel block="same_brand" productId={product.id} />
      <RecommendationCarousel block="recently_viewed" title="Recently viewed" />
    </div>
  );
}
