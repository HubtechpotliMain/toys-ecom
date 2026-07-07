import type { ProductPagePayload } from '@repo/types';
import { parseMoney } from '@/lib/format';

export function pickCompareWinners(products: ProductPagePayload[]) {
  if (!products.length) return {};
  let bestValue = products[0]!;
  let bestRating = products[0]!;
  let bestAge = products[0]!;

  for (const p of products) {
    if (parseMoney(p.basePrice) < parseMoney(bestValue.basePrice)) bestValue = p;
    if ((p.reviewSummary?.averageRating ?? 0) > (bestRating.reviewSummary?.averageRating ?? 0)) bestRating = p;
    const age = p.ageMax ?? 0;
    const bestAgeVal = bestAge.ageMax ?? 0;
    if (age > bestAgeVal) bestAge = p;
  }

  return {
    bestValueId: bestValue.id,
    bestRatingId: bestRating.id,
    bestAgeId: bestAge.id,
  };
}

export function rowsAreDifferent(values: string[]) {
  return new Set(values.filter(Boolean)).size > 1;
}
