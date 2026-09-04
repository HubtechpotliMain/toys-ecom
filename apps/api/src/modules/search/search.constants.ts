export const SEARCH_INDEXES = {
  products: 'products',
  categories: 'categories',
  brands: 'brands',
  collections: 'collections',
  blogs: 'blogs',
} as const;

export type SearchIndexName = (typeof SEARCH_INDEXES)[keyof typeof SEARCH_INDEXES];

export const INDEX_CONFIG: Record<
  SearchIndexName,
  {
    searchableAttributes: string[];
    filterableAttributes: string[];
    sortableAttributes: string[];
    /** Overrides Meili's default ranking order. Omit to keep the defaults. */
    rankingRules?: string[];
    /** Fields returned in hits. Hits are used only for their id, so this stays minimal. */
    displayedAttributes?: string[];
  }
> = {
  products: {
    searchableAttributes: [
      'name',
      'description',
      'brandName',
      'categoryName',
      'shortDescription',
      'keywords',
      'synonyms',
      'hiddenKeywords',
    ],
    filterableAttributes: [
      'isActive',
      'categoryId',
      'brandId',
      'basePrice',
      'compareAtPrice',
      'ageMin',
      'ageMax',
      'brandSlug',
      'categorySlug',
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
    // `boost` was indexed as both filterable and sortable and populated at
    // index time, but no rankingRules were ever set — so Meili applied its
    // defaults and boost ranked nothing at all. Relevance tuning was instead
    // being done in JavaScript after the fact, which is the wrong layer for it.
    // Appending boost after the defaults keeps textual relevance primary and
    // uses boost to break ties, which is what a merchandising weight is for.
    rankingRules: [
      'words',
      'typo',
      'proximity',
      'attribute',
      'sort',
      'exactness',
      'boost:desc',
    ],
    // Product hits are used only for their id — every displayed field is
    // re-read from Postgres — so there is no reason to ship the full indexed
    // document, including the untruncated description, back over the wire.
    displayedAttributes: ['id'],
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
