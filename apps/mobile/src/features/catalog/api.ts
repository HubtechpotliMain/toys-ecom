import type { StorefrontPdpResponse, HomepageBannersPayload, ContentSectionDto, AgeGroupDto, CardView, ReviewListResponse, DiscoveryNavTree } from '@repo/types';
import { api } from '@/core/api/client';
import type {
  BrandEntity,
  BrandPage,
  CategoryPage,
  CategoryTreeNode,
  CollectionEntity,
  CollectionPage,
  DiscoveryLanding,
  HomepageData,
  Paged,
  ProductListFilters,
  SearchResponse,
  SearchView,
  SuggestionsResponse,
} from '@/core/api/types';

const PAGE_SIZE = 20;

function listParams(filters: ProductListFilters, page: number) {
  return {
    page,
    limit: PAGE_SIZE,
    sort: filters.sort,
    brand: filters.brand,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    age: filters.age,
    discount: filters.discount,
    inStock: filters.inStock ? 'true' : undefined,
    subcategory: filters.subcategory,
  };
}

export const catalogApi = {
  homepage: (signal?: AbortSignal) => api.get<HomepageData>('/homepage', { signal }),
  homepageBanners: (signal?: AbortSignal) => api.get<HomepageBannersPayload>('/homepage/banners', { signal }),
  cmsHomepage: (signal?: AbortSignal) => api.get<{ blocks: { id: string; componentKey: string; props?: Record<string, unknown> }[] } | null>('/cms/homepage', { signal }),
  contentSections: (placement = 'homepage', signal?: AbortSignal) => api.get<ContentSectionDto[]>('/content/sections', { params: { placement }, signal }),
  ageGroups: (signal?: AbortSignal) => api.get<AgeGroupDto[]>('/content/age-groups', { signal }),
  recommendations: (block: string, signal?: AbortSignal) => api.get<CardView[]>(`/recommendations/${encodeURIComponent(block)}`, { signal }),

  categoryTree: (signal?: AbortSignal) => api.get<CategoryTreeNode[]>('/categories/tree', { signal }),
  category: (slug: string, filters: ProductListFilters, page: number, signal?: AbortSignal) =>
    api.get<CategoryPage>(`/categories/${encodeURIComponent(slug)}`, { params: listParams(filters, page), signal }),

  products: (filters: ProductListFilters, page: number, signal?: AbortSignal) =>
    api.requestWithMeta<SearchView[]>('/products', {
      params: { ...listParams(filters, page), category: filters.category, featured: filters.featured, dimension: filters.dimension, q: filters.q },
      signal,
    }) as Promise<Paged<SearchView>>,

  product: (slugOrId: string, signal?: AbortSignal) => api.get<StorefrontPdpResponse>(`/products/${encodeURIComponent(slugOrId)}`, { signal }),
  reviews: (productId: string, page: number, signal?: AbortSignal) =>
    api.get<ReviewListResponse | { data: ReviewListResponse['data']; meta: ReviewListResponse['meta'] }>(`/products/${productId}/reviews`, { params: { page, limit: 10 }, signal }),

  brands: (signal?: AbortSignal) => api.get<BrandEntity[]>('/brands', { signal }),
  brand: (slug: string, signal?: AbortSignal) => api.get<BrandPage>(`/brands/${encodeURIComponent(slug)}`, { signal }),
  collections: (signal?: AbortSignal) => api.get<CollectionEntity[]>('/collections', { signal }),
  collection: (slug: string, signal?: AbortSignal) => api.get<CollectionPage>(`/collections/${encodeURIComponent(slug)}`, { signal }),

  discoveryNav: (signal?: AbortSignal) => api.get<DiscoveryNavTree>('/discovery', { signal }),
  discoveryLanding: (type: string, slug: string, signal?: AbortSignal) => api.get<DiscoveryLanding>(`/discovery/${type}/${slug}`, { params: { page: 1, limit: PAGE_SIZE }, signal }),
  discoveryProducts: (type: string, slug: string, filters: ProductListFilters, page: number, signal?: AbortSignal) =>
    api.requestWithMeta<SearchView[]>(`/discovery/${type}/${slug}/products`, { params: listParams(filters, page), signal }) as Promise<Paged<SearchView>>,

  search: (q: string, filters: ProductListFilters & { categoryId?: string; brandId?: string; minRating?: number }, offset: number, signal?: AbortSignal) =>
    api.get<SearchResponse>('/search', {
      params: {
        q,
        categoryId: filters.categoryId,
        brandId: filters.brandId,
        brand: filters.brand,
        minPrice: filters.minPrice,
        maxPrice: filters.maxPrice,
        age: filters.age,
        minRating: filters.minRating,
        inStock: filters.inStock ? 'true' : undefined,
        sort: filters.sort,
        limit: PAGE_SIZE,
        offset,
      },
      signal,
    }),
  suggestions: (q: string, signal?: AbortSignal) => api.get<SuggestionsResponse>('/search/suggestions', { params: { q, limit: 8 }, signal }),
  trending: (signal?: AbortSignal) => api.get<{ query: string }[] | { trending: string[] }>('/search/trending', { params: { limit: 8 }, signal }),
  searchClick: (query: string, productId?: string) => api.post<null>('/search/click', { query, productId }, { timeoutMs: 5_000 }).catch(() => null),
  bannerEvent: (itemId: string, type: 'impression' | 'click') => api.post<null>(`/banners/items/${itemId}/${type}`, undefined, { timeoutMs: 5_000 }).catch(() => null),
};

export const CATALOG_PAGE_SIZE = PAGE_SIZE;
