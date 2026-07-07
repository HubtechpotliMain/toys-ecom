import type { ProductPagePayload } from '@repo/types';
import { Badge } from '@repo/ui/badge';
import { pickCompareWinners } from '@/lib/compare-utils';

interface CompareWinnerBadgesProps {
  products: ProductPagePayload[];
}

export function CompareWinnerBadges({ products }: CompareWinnerBadgesProps) {
  const winners = pickCompareWinners(products);
  if (products.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-2">
      <Badge variant="secondary">Best value: {products.find((p) => p.id === winners.bestValueId)?.name}</Badge>
      <Badge variant="secondary">Best rating: {products.find((p) => p.id === winners.bestRatingId)?.name}</Badge>
      <Badge variant="secondary">Best for age: {products.find((p) => p.id === winners.bestAgeId)?.name}</Badge>
    </div>
  );
}
