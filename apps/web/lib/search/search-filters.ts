import type { SearchParamsState } from '@/lib/search/search-url';

/**
 * Filter options for the search results page — one definition for the
 * desktop sidebar (server-rendered links) and the phone filter sheet
 * (client draft state). Plain module on purpose: a server component that
 * imports a constant from a `'use client'` file receives a client reference,
 * not the data.
 */
export const SEARCH_SORTS = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'popularity', label: 'Popularity' },
  { value: 'price_asc', label: 'Price — Low to High' },
  { value: 'price_desc', label: 'Price — High to Low' },
  { value: 'newest', label: 'Newest First' },
  { value: 'rating', label: 'Customer Rating' },
] as const;
export type SearchSortValue = (typeof SEARCH_SORTS)[number]['value'];
export const SORT_VALUES = new Set<string>(SEARCH_SORTS.map((s) => s.value));

export function sortLabel(value: string | undefined) {
  return SEARCH_SORTS.find((s) => s.value === value)?.label ?? 'Relevance';
}

export const PRICE_BUCKETS = [
  { id: '0-250', label: 'Under ₹250', min: '', max: '250' },
  { id: '250-500', label: '₹250 – ₹500', min: '250', max: '500' },
  { id: '500-1000', label: '₹500 – ₹1,000', min: '500', max: '1000' },
  { id: '1000-2000', label: '₹1,000 – ₹2,000', min: '1000', max: '2000' },
  { id: '2000-5000', label: '₹2,000 – ₹5,000', min: '2000', max: '5000' },
  { id: '5000-', label: 'Over ₹5,000', min: '5000', max: '' },
] as const;

/** Age bands as the catalogue's age dimension names them (`?age=` slugs). */
export const AGE_OPTIONS = [
  { slug: '0-12-months', label: '0–12 months' },
  { slug: '1-3-years', label: '1–3 years' },
  { slug: '3-5-years', label: '3–5 years' },
  { slug: '5-8-years', label: '5–8 years' },
  { slug: '8-12-years', label: '8–12 years' },
  { slug: '13-18-years', label: 'Teenagers' },
  { slug: 'adults', label: 'Adults & collectors' },
] as const;

export function activePriceBucket(state: SearchParamsState) {
  return PRICE_BUCKETS.find((b) => (state.minPrice ?? '') === b.min && (state.maxPrice ?? '') === b.max) ?? null;
}

export function priceLabel(state: SearchParamsState) {
  const bucket = activePriceBucket(state);
  if (bucket) return bucket.label;
  if (state.minPrice && state.maxPrice) return `₹${state.minPrice} – ₹${state.maxPrice}`;
  if (state.maxPrice) return `Under ₹${state.maxPrice}`;
  if (state.minPrice) return `Over ₹${state.minPrice}`;
  return null;
}

export function ageLabel(slug: string | undefined) {
  return AGE_OPTIONS.find((a) => a.slug === slug)?.label ?? null;
}

/** How many filters are applied (for the "Filter (2)" badge). Sort is not a filter. */
export function activeFilterCount(state: SearchParamsState) {
  return [state.category, state.minPrice || state.maxPrice, state.age, state.inStock, state.brand].filter(Boolean).length;
}
