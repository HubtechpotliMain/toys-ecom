import type { CardView, SearchView } from '@repo/types';
import type { AutocompleteResult, SearchResult } from '@/lib/api-types';

/** Unified navigable item for keyboard traversal */
export type SearchItemType =
  | 'product'
  | 'collection'
  | 'brand'
  | 'platform'
  | 'suggestion'
  | 'trending'
  | 'history'
  | 'passion'
  | 'age'
  | 'recent-product'
  | 'view-all';

export interface SearchNavItem {
  id: string;
  type: SearchItemType;
  label: string;
  href: string;
  subtitle?: string;
  product?: SearchView | CardView;
  badge?: 'new' | 'bestseller';
  /** "in Remote Control (RC)" — a query suggestion narrowed to one category. */
  scope?: string;
  /** Small image for a suggestion row (a matching product's thumbnail). */
  thumbnailUrl?: string | null;
  /** Text the ↖ "fill" button puts in the box without searching. */
  fillText?: string;
  /** What kind of suggestion this was, for search analytics. */
  suggestionType?: 'product' | 'query' | 'category' | 'brand' | 'recent' | 'trending' | 'correction';
}

export interface SearchResultGroup {
  id: string;
  title: string;
  items: SearchNavItem[];
  viewAllHref?: string;
  viewAllLabel?: string;
}

export interface SearchContext {
  query: string;
  results: AutocompleteResult | null;
  recentSearches: string[];
}

/**
 * Extension points for future AI / voice / semantic search.
 * Wire providers at app bootstrap — do not implement here.
 */
export interface SearchEnhancementProvider {
  id: string;
  /** Semantic / vector search replacement */
  semanticSearch?: (query: string, limit?: number) => Promise<SearchResult | null>;
  /** Voice input transcription */
  voiceSearch?: () => Promise<string | null>;
  /** Natural language query parsing */
  naturalLanguageSearch?: (query: string) => Promise<SearchResult | null>;
  /** Image-based product discovery */
  imageSearch?: (file: File) => Promise<SearchResult | null>;
  /** Contextual AI suggestions in empty / results state */
  aiRecommendations?: (context: SearchContext) => Promise<SearchNavItem[]>;
}

export const searchEnhancementRegistry: SearchEnhancementProvider[] = [];

export function registerSearchEnhancement(provider: SearchEnhancementProvider) {
  searchEnhancementRegistry.push(provider);
}
