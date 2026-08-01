import type { PDPView } from '@repo/types';
import { Badge } from '@repo/ui/badge';
import { pickCompareWinners } from '@/lib/compare-utils';

export function CompareWinnerBadges({ products }: { products: PDPView[] }) {
  const winners = pickCompareWinners(products);
  if (products.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-2">
      <Badge variant="secondary">
        Best value: {products.find((p) => p.id === winners.bestValueId)?.general.name}
      </Badge>
      <Badge variant="secondary">
        Best rating: {products.find((p) => p.id === winners.bestRatingId)?.general.name}
      </Badge>
      <Badge variant="secondary">
        Best for age: {products.find((p) => p.id === winners.bestAgeId)?.general.name}
      </Badge>
    </div>
  );
}
