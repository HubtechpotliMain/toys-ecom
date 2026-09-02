import type { PDPView, ProductViewVariant } from '@repo/types';
import { calculateDiscount, formatPrice } from '@/lib/format';

export function getDisplayPrice(product: PDPView, variant?: ProductViewVariant | null) {
  const price = variant?.pricing?.sellingPrice ?? product.pricing?.sellingPrice ?? '0';
  const compareAt = variant?.pricing?.compareAtPrice ?? product.pricing?.compareAtPrice ?? null;
  const discount = calculateDiscount(price, compareAt);
  const savings = compareAt ? parseFloat(compareAt) - parseFloat(price) : 0;
  return { price, compareAt, discount, savings: savings > 0 ? savings : 0 };
}

export function formatAgeRange(ageMin: number | null, ageMax: number | null): string | null {
  if (ageMin == null && ageMax == null) return null;
  const minY = ageMin != null ? Math.floor(ageMin / 12) : 0;
  const maxY = ageMax != null ? Math.floor(ageMax / 12) : null;
  if (maxY != null) return `${minY}–${maxY} years`;
  return `${minY}+ years`;
}

export function formatSavings(amount: number) {
  return formatPrice(amount);
}

export function variantInStock(v: ProductViewVariant | undefined | null) {
  return Boolean(v?.inventory?.inStock);
}
