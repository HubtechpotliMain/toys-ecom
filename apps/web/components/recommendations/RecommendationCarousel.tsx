'use client';

import dynamic from 'next/dynamic';
import type { RecommendationBlock } from '@repo/types';
import { useRecommendations } from '@/hooks/use-recommendations';

const ProductCarousel = dynamic(
  () => import('@/components/products/ProductCarousel').then((m) => m.ProductCarousel),
  { ssr: false, loading: () => <div className="h-48 animate-pulse rounded-friendly bg-muted" /> },
);

const BLOCK_TITLES: Partial<Record<RecommendationBlock, string>> = {
  also_bought: 'Customers also bought',
  frequently_bought_together: 'Frequently bought together',
  related: 'Related products',
  similar_category: 'Similar products',
  same_brand: 'More from this brand',
  trending: 'Trending now',
  best_sellers: 'Best sellers',
  recently_viewed: 'Recently viewed',
  new_arrivals: 'New arrivals',
  discounted: 'On sale',
};

interface RecommendationCarouselProps {
  block: RecommendationBlock;
  productId?: string;
  title?: string;
  limit?: number;
  className?: string;
}

export function RecommendationCarousel({
  block,
  productId,
  title,
  limit = 8,
  className,
}: RecommendationCarouselProps) {
  const { data: products = [], isLoading } = useRecommendations(block, productId, limit);

  if (isLoading) {
    return <div className={`h-48 animate-pulse rounded-friendly bg-muted ${className ?? ''}`} />;
  }

  if (!products.length) return null;

  return (
    <section className={className} aria-labelledby={`rec-${block}`}>
      <h2 id={`rec-${block}`} className="mb-4 font-display text-xl font-bold text-surface-ink">
        {title ?? BLOCK_TITLES[block] ?? 'Recommended for you'}
      </h2>
      <ProductCarousel products={products} recommendationBlock={block} surface="recommendation" />
    </section>
  );
}
