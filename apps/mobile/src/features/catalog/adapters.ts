import type { CardView, ProductListItem } from '@repo/types';

/**
 * The PDP's `recommendations` blocks are the legacy `ProductListItem` shape
 * (basePrice / imageUrl / brandName) while every other surface is a
 * `CardView`. Normalise here so `ProductCard` has exactly one input type and
 * never reads `pricing` off an object that does not have it.
 */
export function productListItemToCard(item: ProductListItem): CardView {
  return {
    id: item.id,
    slug: item.slug,
    name: item.name,
    brand: item.brandName ? { id: '', name: item.brandName, slug: '' } : null,
    thumbnailUrl: item.imageUrl,
    thumbnail: null,
    pricing: {
      sellingPrice: item.basePrice,
      mrp: item.compareAtPrice,
      compareAtPrice: item.compareAtPrice,
      currency: 'INR',
      discountPercent: null,
    },
    inStock: true,
    flags: { featured: item.isFeatured, trending: false, newArrival: false, bestSeller: false, recommended: false } as CardView['flags'],
    averageRating: null,
    reviewCount: 0,
  };
}

export function isCardView(value: unknown): value is CardView {
  return Boolean(value && typeof value === 'object' && 'pricing' in (value as object) && 'slug' in (value as object));
}

/** Accepts either shape (defensive: the API may upgrade a block to CardView later). */
export function toCards(items: (ProductListItem | CardView)[] | null | undefined): CardView[] {
  return (items ?? []).map((i) => (isCardView(i) ? i : productListItemToCard(i)));
}
