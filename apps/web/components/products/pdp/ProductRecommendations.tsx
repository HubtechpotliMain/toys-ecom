'use client';

import type { PDPView } from '@repo/types';
import { RecommendationCarousel } from '@/components/recommendations/RecommendationCarousel';

interface ProductRecommendationsProps {
  product: PDPView;
}

export function ProductRecommendations({ product }: ProductRecommendationsProps) {
  return (
    <div className="space-y-10">
      <RecommendationCarousel block="frequently_bought_together" productId={product.id} title="Frequently Bought Together" />
      <RecommendationCarousel block="also_bought" productId={product.id} title="Customers Also Bought" />
      <RecommendationCarousel block="related" productId={product.id} title="Continue Your Journey" />
      <RecommendationCarousel block="same_brand" productId={product.id} />
      <RecommendationCarousel block="recently_viewed" title="Recently Viewed" />
    </div>
  );
}
