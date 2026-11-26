import type { SearchEngineName } from './engines/product-retrieval.service';

/** Shapes and helpers shared by the search response builders. */

export interface SearchCorrection {
  /** auto = results shown are for `corrected`; suggest = results are for the original. */
  mode: 'auto' | 'suggest';
  original: string;
  corrected: string;
  /** For `suggest` on a zero-result page: how many results the suggestion has. */
  resultCount?: number;
}

export interface SearchOptions {
  userId?: string;
  sessionId?: string;
  source?: string;
  guestId?: string;
  /** Never auto-apply a spelling correction ("Search instead for …"). */
  exact?: boolean;
  /** Force the Hinglish pipeline on or off; unset = the SEARCH_HINGLISH_V2 rollout decides. */
  hinglishV2?: boolean;
}

export function emptySearchResponse(query: string, trending: string[], engine: SearchEngineName) {
  return {
    products: [],
    categories: [],
    brands: [],
    collections: [],
    blogs: [],
    suggestions: [],
    trending,
    browseCategories: undefined as Array<{ slug: string; name: string; href: string; count: number }> | undefined,
    query,
    effectiveQuery: '',
    total: 0,
    latencyMs: 0,
    page: 1,
    pageSize: 0,
    totalPages: 0,
    correction: null as SearchCorrection | null,
    understood: null as { from: string; as: string } | null,
    relaxed: false,
    relaxedBy: null as 'words' | 'filters' | null,
    related: [] as string[],
    intent: null,
    engine,
    degraded: false,
    facets: { categories: [] as Array<{ slug: string; name: string; href: string; count: number; kind: string }> },
  };
}

export const EMPTY_ENTITIES = {
  categories: [] as Array<{ id: string; name: string; slug: string; description: null; imageUrl: null }>,
  brands: [] as Array<{ id: string; name: string; slug: string; description: string | null; logoUrl: string | null }>,
  collections: [] as Array<{ id: string; name: string; slug: string; description: string | null }>,
  blogs: [] as Array<{ id: string; title: string; slug: string; excerpt: string | null; coverImageUrl: string | null }>,
  facets: { categories: [] as Array<{ slug: string; name: string; href: string; count: number; kind: 'category' | 'subcategory' }> },
};

export function clamp(n: number, min: number, max: number) {
  return Math.min(Math.max(n, min), max);
}
