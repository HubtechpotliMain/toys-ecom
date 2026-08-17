/**
 * Shared sort vocabulary for product listings (category PLP, /products,
 * search). Backends differ slightly in which `sort` values they accept
 * (category/products use `popular`; search uses `popularity`), so this is
 * NOT one universal value list — it's the shared LABEL wording so a
 * customer sees "Bestsellers" / "Newest" / "Customer Rating" everywhere
 * instead of three different phrasings for the same concept. Each page
 * still declares its own allowed `value`s to avoid changing the API contract.
 */
export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'popular', label: 'Bestsellers' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'rating', label: 'Customer Rating' },
  { value: 'discount', label: 'Discount' },
] as const;

export type SortOptionValue = (typeof SORT_OPTIONS)[number]['value'];
