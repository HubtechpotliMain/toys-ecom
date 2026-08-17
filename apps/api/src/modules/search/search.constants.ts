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
  inStock?: boolean;
  minRating?: number;
  isFeatured?: boolean;
  sort?: SearchSort;
}
