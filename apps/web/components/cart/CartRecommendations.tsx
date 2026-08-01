'use client';

import { useCart } from '@/hooks/use-cart';
import { RecommendationCarousel } from '@/components/recommendations/RecommendationCarousel';

export function CartRecommendations() {
  const { cart } = useCart();
  const firstProductId = cart?.items[0]?.product.id;

  return (
    <div className="mt-8 space-y-10">
      {firstProductId ? (
        <RecommendationCarousel
          block="also_bought"
          productId={firstProductId}
          title="You might also like"
        />
      ) : (
        <RecommendationCarousel block="trending" title="Trending now" />
      )}
      <RecommendationCarousel block="best_sellers" title="Best sellers" />
    </div>
  );
}
