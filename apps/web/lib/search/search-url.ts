/**
 * The search results page's URL is its whole state — query, filters, sort and
 * page — so it can be shared, bookmarked and walked with Back/Forward. Every
 * link on the page is built here, so changing one control keeps the others.
 */
export const SEARCH_PARAM_KEYS = ['q', 'sort', 'brand', 'category', 'age', 'minPrice', 'maxPrice', 'inStock', 'page', 'exact'] as const;
export type SearchParamKey = (typeof SEARCH_PARAM_KEYS)[number];
export type SearchParamsState = Partial<Record<SearchParamKey, string>>;

/** Overrides: a string sets the param, `null` removes it. Changing anything but `page` resets to page 1. */
export function buildSearchHref(current: SearchParamsState, overrides: Partial<Record<SearchParamKey, string | null>> = {}) {
  const next: SearchParamsState = { ...current };
  for (const [key, value] of Object.entries(overrides) as Array<[SearchParamKey, string | null]>) {
    if (value === null || value === '') delete next[key];
    else next[key] = value;
  }
  const changesResults = Object.keys(overrides).some((k) => k !== 'page');
  if (changesResults && !('page' in overrides)) delete next.page;
  if (next.page === '1') delete next.page;
  if (next.sort === 'relevance') delete next.sort;
  // A new query is a new search: never carry "search exactly" over to it.
  if ('q' in overrides && !('exact' in overrides)) delete next.exact;
  const params = new URLSearchParams();
  for (const key of SEARCH_PARAM_KEYS) {
    const v = next[key];
    if (v) params.set(key, v);
  }
  return `/search?${params.toString()}`;
}

/** Picks the known params off Next's searchParams object, first value only. */
export function readSearchParams(sp: Record<string, string | string[] | undefined>): SearchParamsState {
  const out: SearchParamsState = {};
  for (const key of SEARCH_PARAM_KEYS) {
    const raw = sp[key];
    const v = Array.isArray(raw) ? raw[0] : raw;
    if (v && v.length <= 200) out[key] = v;
  }
  return out;
}

export function pageNumber(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 200 ? n : 1;
}

export function priceParam(raw: string | undefined): number | undefined {
  const n = Number(raw);
  return raw && Number.isFinite(n) && n >= 0 ? n : undefined;
}
