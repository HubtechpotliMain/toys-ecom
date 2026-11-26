/**
 * Optional prefix for every index uid, so several environments (staging,
 * production, an offline relevance evaluation) can share one Meilisearch
 * instance without reading or replacing each other's indexes. Read once at
 * load; letters, digits, `_` and `-` only.
 */
const INDEX_PREFIX = (process.env['MEILISEARCH_INDEX_PREFIX'] ?? '').replace(/[^A-Za-z0-9_-]/g, '');

const LOGICAL_INDEXES = ['products', 'categories', 'brands', 'collections', 'blogs'] as const;
export type LogicalIndex = (typeof LOGICAL_INDEXES)[number];
export const LOGICAL_INDEX_NAMES: readonly LogicalIndex[] = LOGICAL_INDEXES;

export const SEARCH_INDEXES = Object.fromEntries(
  LOGICAL_INDEXES.map((name) => [name, `${INDEX_PREFIX}${name}`]),
) as { readonly [K in LogicalIndex]: string };

export type SearchIndexName = string;

/** Index settings by logical name ("products"), whatever the prefix. */
export function logicalIndexName(uid: string): LogicalIndex {
  const bare = INDEX_PREFIX && uid.startsWith(INDEX_PREFIX) ? uid.slice(INDEX_PREFIX.length) : uid;
  return (LOGICAL_INDEXES as readonly string[]).includes(bare) ? (bare as LogicalIndex) : 'products';
}

export const INDEX_CONFIG: Record<
  LogicalIndex,
  {
    searchableAttributes: string[];
    filterableAttributes: string[];
    sortableAttributes: string[];
    /** Overrides Meili's default ranking order. Omit to keep the defaults. */
    rankingRules?: string[];
    /** Fields returned in hits. Hits are used only for their id, so this stays minimal. */
    displayedAttributes?: string[];
    /** Words that never get typo tolerance on this index (model codes). */
    typoDisabledAttributes?: string[];
  }
> = {
  products: {
    // Order is relevance: Meili's `attribute` rule ranks a match in an earlier
    // attribute above one in a later attribute. A product NAMED "puzzle" beats
    // one whose subcategory is puzzles, which beats one that merely lists
    // "puzzle" among thirty admin keywords, which beats a description mention.
    // Subcategory and category names were not searchable at all before, which
    // is why "board games" (a subcategory) and "outdoor" (a category) were
    // among the most frequent zero-result queries in production.
    searchableAttributes: [
      'name',
      'subcategoryName',
      'categoryName',
      'synonyms',
      'keywords',
      'brandName',
      'hiddenKeywords',
      'shortDescription',
      'skus',
      'description',
    ],
    filterableAttributes: [
      'isActive',
      'categoryId',
      'categorySlug',
      'subcategoryId',
      'subcategorySlug',
      'brandId',
      'brandSlug',
      'basePrice',
      'compareAtPrice',
      'ageMin',
      'ageMax',
      'dimensionSlugs',
      'inStock',
      'isFeatured',
      'hasDiscount',
      'averageRating',
      'boost',
    ],
    sortableAttributes: [
      'basePrice',
      'popularityScore',
      'trendingScore',
      'publishedAt',
      'averageRating',
      'reviewCount',
      'boost',
    ],
    // Textual relevance first (Meili's defaults, in their default order), then
    // three tie-breakers, weakest last: a product that can ship today, the
    // admin's merchandising boost, then measured popularity. None of them can
    // lift a weaker text match above a stronger one — they only order products
    // the query matched equally well.
    rankingRules: [
      'words',
      'typo',
      'proximity',
      'attribute',
      'sort',
      'exactness',
      'stockRank:desc',
      'boost:desc',
      'popularityScore:desc',
    ],
    // Product hits are used only for their id — every displayed field is
    // re-read from Postgres — so there is no reason to ship the full indexed
    // document, including the untruncated description, back over the wire.
    // The sort fields ride along (a few numbers per hit) so a requested sort
    // can be made strict in `ProductRetrievalService.sortedStrictly`. An index
    // still on the old setting simply returns no sort fields and keeps the
    // engine's order, so this is safe to deploy before the settings re-apply.
    displayedAttributes: ['id', 'basePrice', 'hasDiscount', 'popularityScore', 'trendingScore', 'averageRating', 'publishedAt'],
    typoDisabledAttributes: ['skus'],
  },
  categories: {
    searchableAttributes: ['name', 'description'],
    filterableAttributes: ['isActive', 'isFeatured'],
    sortableAttributes: ['sortOrder', 'name'],
  },
  brands: {
    searchableAttributes: ['name', 'description'],
    filterableAttributes: ['isActive'],
    sortableAttributes: ['name'],
  },
  collections: {
    searchableAttributes: ['name', 'description'],
    filterableAttributes: ['collectionType', 'isActive'],
    sortableAttributes: ['name'],
  },
  blogs: {
    searchableAttributes: ['title', 'excerpt', 'content', 'authorName'],
    filterableAttributes: ['isPublished'],
    sortableAttributes: ['publishedAt', 'title'],
  },
};

export type SearchSort =
  | 'relevance'
  | 'popularity'
  | 'newest'
  | 'price_asc'
  | 'price_desc'
  | 'rating'
  | 'trending'
  | 'discount';

export const SORT_TO_MEILI: Record<Exclude<SearchSort, 'relevance'>, string[]> = {
  popularity: ['popularityScore:desc'],
  newest: ['publishedAt:desc'],
  price_asc: ['basePrice:asc'],
  price_desc: ['basePrice:desc'],
  rating: ['averageRating:desc'],
  trending: ['trendingScore:desc'],
  discount: ['hasDiscount:desc', 'basePrice:asc'],
};

export interface SearchFilters {
  categoryId?: string;
  brandId?: string;
  /** Slug form, e.g. `?brand=lego` — matches the same param name/value the
   *  category and /products pages already use, so the storefront's shared
   *  FilterSidebar/ActiveFilters need zero param-naming special-casing to
   *  work on the search page too. Resolved against the indexed `brandSlug`
   *  filterable attribute (already present in INDEX_CONFIG.products). */
  brandSlug?: string;
  /** `?category=<slug>` — the category facet on the search results page. */
  categorySlug?: string;
  collectionId?: string;
  minPrice?: number;
  maxPrice?: number;
  ageMin?: number;
  ageMax?: number;
  /** Age band slug (e.g. `3-5-years`); matches curated `dimensionSlugs` OR the numeric range. */
  ageSlug?: string;
  inStock?: boolean;
  minRating?: number;
  isFeatured?: boolean;
  sort?: SearchSort;
}
