import type { PDPView } from '@repo/types';
import { parseMoney } from '@/lib/format';

export function pickCompareWinners(products: PDPView[]) {
  if (!products.length) return {};
  let bestValue = products[0]!;
  let bestRating = products[0]!;
  let bestAge = products[0]!;

  for (const p of products) {
    if (parseMoney(p.pricing.sellingPrice) < parseMoney(bestValue.pricing.sellingPrice)) bestValue = p;
    if ((p.reviews.summary.averageRating ?? 0) > (bestRating.reviews.summary.averageRating ?? 0)) bestRating = p;
    const age = p.general.ageMax ?? 0;
    const bestAgeVal = bestAge.general.ageMax ?? 0;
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
