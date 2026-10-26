import type { SearchFilters } from '../search.constants';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;
const MAX_PRICE = 10_000_000;
const MAX_AGE_MONTHS = 240;

function finite(n: unknown, max: number): number | undefined {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max ? n : undefined;
}

/**
 * Filters a request may legitimately carry, with every value checked against
 * the shape it must have. Anything else is dropped, not interpolated: the
 * previous builder put `categoryId`/`brandId` straight from the query string
 * into the Meilisearch filter expression, so `?categoryId=x" OR isActive = false OR id = "y`
 * could widen a search to unpublished products.
 */
export function sanitizeFilters(f: SearchFilters = {}): SearchFilters {
  const out: SearchFilters = {};
  if (f.categoryId && UUID.test(f.categoryId)) out.categoryId = f.categoryId;
  if (f.brandId && UUID.test(f.brandId)) out.brandId = f.brandId;
  if (f.brandSlug && SLUG.test(f.brandSlug)) out.brandSlug = f.brandSlug;
  if (f.categorySlug && SLUG.test(f.categorySlug)) out.categorySlug = f.categorySlug;
  if (f.ageSlug && SLUG.test(f.ageSlug)) out.ageSlug = f.ageSlug;
  const minPrice = finite(f.minPrice, MAX_PRICE);
  const maxPrice = finite(f.maxPrice, MAX_PRICE);
  if (minPrice !== undefined) out.minPrice = minPrice;
  if (maxPrice !== undefined) out.maxPrice = maxPrice;
  if (out.minPrice !== undefined && out.maxPrice !== undefined && out.minPrice > out.maxPrice) {
    [out.minPrice, out.maxPrice] = [out.maxPrice, out.minPrice];
  }
  const ageMin = finite(f.ageMin, MAX_AGE_MONTHS);
  const ageMax = finite(f.ageMax, MAX_AGE_MONTHS);
  if (ageMin !== undefined) out.ageMin = ageMin;
  if (ageMax !== undefined) out.ageMax = ageMax;
  const minRating = finite(f.minRating, 5);
  if (minRating !== undefined) out.minRating = minRating;
  if (f.inStock === true) out.inStock = true;
  if (f.isFeatured === true) out.isFeatured = true;
  if (f.sort) out.sort = f.sort;
  return out;
}

/**
 * Meilisearch filter expression for already-sanitized filters. `isActive =
 * true` is always present: the index only ever holds visible products, but
 * this keeps a stale document from leaking if a delete was missed.
 */
export function buildMeiliFilter(filters: SearchFilters = {}): string {
  const parts: string[] = ['isActive = true'];
  if (filters.categoryId) parts.push(`categoryId = "${filters.categoryId}"`);
  if (filters.categorySlug) {
    // A slug may name a category or a subcategory; both facets use slugs.
    parts.push(`(categorySlug = "${filters.categorySlug}" OR subcategorySlug = "${filters.categorySlug}")`);
  }
  if (filters.brandId) parts.push(`brandId = "${filters.brandId}"`);
  if (filters.brandSlug) parts.push(`brandSlug = "${filters.brandSlug}"`);
  if (filters.minPrice !== undefined) parts.push(`basePrice >= ${filters.minPrice}`);
  if (filters.maxPrice !== undefined) parts.push(`basePrice <= ${filters.maxPrice}`);
  const ageRange: string[] = [];
  if (filters.ageMin !== undefined) ageRange.push(`ageMax >= ${filters.ageMin}`);
  if (filters.ageMax !== undefined) ageRange.push(`ageMin <= ${filters.ageMax}`);
  if (filters.ageSlug) {
    // Curated membership wins; the numeric range only covers products with
    // no curated age (mirrors CatalogRepository.ageBandCond).
    const member = `dimensionSlugs = "age:${filters.ageSlug}"`;
    parts.push(ageRange.length ? `(${member} OR (${ageRange.join(' AND ')}))` : member);
  } else if (ageRange.length) {
    parts.push(`(${ageRange.join(' AND ')})`);
  }
  if (filters.inStock === true) parts.push('inStock = true');
  if (filters.minRating !== undefined) parts.push(`averageRating >= ${filters.minRating}`);
  if (filters.isFeatured) parts.push('isFeatured = true');
  return parts.join(' AND ');
}
