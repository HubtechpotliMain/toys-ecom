import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { catalogApi, discoveryApi } from '@/lib/api';
import { ApiClientError } from '@/lib/api-client';
import { Breadcrumbs, type BreadcrumbItem } from '@/components/common/Breadcrumbs';
import { CategoryHero, PlpToolbar } from '@/components/category';
import { CategorySeoFooter } from '@/components/category/CategorySeoFooter';
import { ProductListingLoadMore } from '@/components/products/ProductListingLoadMore';
import { FilterSidebar } from '@/components/products/FilterSidebar';
import { ActiveFilters } from '@/components/products/ActiveFilters';
import { EmptyState } from '@/components/common/EmptyState';
import { JsonLd } from '@/components/seo/JsonLd';
import { categoryJsonLd } from '@/lib/json-ld';
import { followLegacyRedirect } from '@/lib/seo/legacy-redirect';
import type { ProductFilter, SearchView } from '@repo/types';
import type { CategoryDetail, Subcategory } from '@/lib/api-types';
import { categoryMeta } from '@/lib/seo-engine';
import plpStyles from '@/components/category/category-plp.module.css';

export type SearchParams = Record<string, string | string[] | undefined>;

export const PRODUCTS_PER_PAGE = 40;

// ─── Param parsing ────────────────────────────────────────────────────────────

export function firstParam(raw: string | string[] | undefined): string | undefined {
  if (Array.isArray(raw)) return raw[0];
  return raw || undefined;
}

function parseSort(raw: string | string[] | undefined): ProductFilter['sort'] {
  const value = firstParam(raw);
  if (value === 'popular' || value === 'price_asc' || value === 'price_desc' || value === 'newest') {
    return value;
  }
  return 'newest';
}

function parseOptionalNumber(raw: string | string[] | undefined): number | undefined {
  const value = firstParam(raw);
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function parsePage(raw: string | string[] | undefined): number {
  const n = parseOptionalNumber(raw);
  return n && n >= 1 ? Math.floor(n) : 1;
}

/**
 * Refinements that never earn their own indexable URL. `subcategory` is NOT
 * here — it is a path segment now, not a facet. `sort` IS here: a re-ordered
 * listing is the same page.
 */
export function hasFacetFilter(sp: SearchParams): boolean {
  return Boolean(
    firstParam(sp.brand) ||
      firstParam(sp.age) ||
      firstParam(sp.minPrice) ||
      firstParam(sp.maxPrice) ||
      firstParam(sp.discount) ||
      firstParam(sp.inStock) ||
      firstParam(sp.sort),
  );
}

// ─── Legacy `?subcategory=` → path ────────────────────────────────────────────

/**
 * Subcategories used to live at `/categories/{cat}?subcategory={sub}`. That
 * form is a 301 to `/categories/{cat}/{sub}` — but only when the slug really
 * belongs to the category, so a hand-typed value cannot mint a redirect to a
 * page that does not exist. Every other query parameter is preserved.
 */
export function legacySubcategoryTarget(
  categorySlug: string,
  sp: SearchParams,
  subcategories: Subcategory[],
): string | null {
  const requested = firstParam(sp.subcategory);
  if (!requested) return null;
  const match = subcategories.find((s) => s.slug.toLowerCase() === requested.toLowerCase());
  if (!match) return null;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    if (key === 'subcategory') continue;
    const v = firstParam(value);
    if (v) params.set(key, v);
  }
  const qs = params.toString();
  return `/categories/${categorySlug.toLowerCase()}/${match.slug.toLowerCase()}${qs ? `?${qs}` : ''}`;
}

// ─── Data ─────────────────────────────────────────────────────────────────────

async function loadCategoryOr404(
  slug: string,
  filters?: ProductFilter & { page?: number; subcategory?: string },
  requestPath?: string,
): Promise<CategoryDetail> {
  let res: Awaited<ReturnType<typeof catalogApi.getCategory>>;
  try {
    res = await catalogApi.getCategory(slug, filters);
  } catch (err) {
    // Only a 404 means the category is gone. A 429, 5xx or network error is
    // rethrown: on a cached page ISR then keeps the last good render instead
    // of caching "not found" for a live category.
    if (!(err instanceof ApiClientError && err.status === 404)) throw err;
    if (requestPath) await followLegacyRedirect(requestPath);
    notFound();
  }
  if (!res.data) notFound();
  return res.data;
}

function resolveSubcategory(category: CategoryDetail, subSlug: string | undefined): Subcategory | null {
  if (!subSlug) return null;
  return (category.subcategories ?? []).find((s) => s.slug.toLowerCase() === subSlug.toLowerCase()) ?? null;
}

async function loadFacets() {
  try {
    const [brandsRes, agesRes] = await Promise.all([catalogApi.getBrands(), discoveryApi.getByType('age')]);
    const brands = (brandsRes.data ?? [])
      .filter((b) => b.slug && b.name)
      .slice(0, 40)
      .map((b) => ({ slug: b.slug, name: b.name }));
    const ages = (agesRes.data ?? []).filter((a) => a.slug && a.name).map((a) => ({ slug: a.slug, name: a.name }));
    return { brands, ages };
  } catch {
    return { brands: [], ages: [] };
  }
}

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function categoryPageMetadata(args: {
  slug: string;
  subSlug?: string;
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { slug, subSlug, searchParams: sp } = args;
  const page = parsePage(sp.page);
  const facets = hasFacetFilter(sp);

  // notFound() outside try-catch so it fires before streaming begins.
  let category: CategoryDetail;
  try {
    const res = await catalogApi.getCategory(slug, {
      limit: 1,
      ...(subSlug ? { subcategory: subSlug } : {}),
    });
    if (!res.data) notFound();
    category = res.data;
  } catch (err) {
    // Same rule as the page: never publish "Category Not Found" metadata for a
    // transient API failure.
    if (err instanceof ApiClientError && err.status === 404) notFound();
    throw err;
  }

  const subcategory = resolveSubcategory(category, subSlug);
  if (subSlug && !subcategory) notFound();

  return categoryMeta({
    name: category.name,
    slug: category.slug.toLowerCase(),
    metaTitle: category.metaTitle ?? null,
    metaDescription: category.metaDescription ?? null,
    description: category.description ?? null,
    imageUrl: category.imageUrl ?? null,
    exploreCanonicalPath: category.exploreCanonicalPath ?? null,
    productCount: category.meta?.total ?? null,
    page,
    hasFacetFilter: facets,
    subcategory: subcategory
      ? { name: subcategory.name, slug: subcategory.slug.toLowerCase(), description: subcategory.description ?? null }
      : null,
  });
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export async function CategoryPageView(args: { slug: string; subSlug?: string; searchParams: SearchParams }) {
  const { slug, subSlug, searchParams: sp } = args;
  const requestPath = subSlug ? `/categories/${slug}/${subSlug}` : `/categories/${slug}`;

  const filters: ProductFilter & { page?: number; discount?: string; inStock?: boolean; subcategory?: string } = {
    sort: parseSort(sp.sort),
    limit: PRODUCTS_PER_PAGE,
    page: parsePage(sp.page),
    brand: firstParam(sp.brand),
    age: firstParam(sp.age),
    minPrice: parseOptionalNumber(sp.minPrice),
    maxPrice: parseOptionalNumber(sp.maxPrice),
    discount: firstParam(sp.discount),
    inStock: firstParam(sp.inStock) === '1' ? true : undefined,
    subcategory: subSlug ?? firstParam(sp.subcategory),
  };

  const [category, facets, allCategories] = await Promise.all([
    loadCategoryOr404(slug, filters, requestPath),
    loadFacets(),
    catalogApi.getCategories().then((r) => r.data ?? []).catch(() => []),
  ]);

  // Legacy query form → canonical path form.
  if (!subSlug) {
    const target = legacySubcategoryTarget(category.slug, sp, category.subcategories ?? []);
    if (target) permanentRedirect(target);
  }

  const subcategory = resolveSubcategory(category, subSlug);
  if (subSlug && !subcategory) notFound();

  // Everything a later batch must repeat so it stays in the same filtered,
  // sorted result set. `page` and `limit` are supplied per batch.
  const { page: _page, limit: _limit, ...batchFilters } = filters;

  const products: SearchView[] = Array.isArray(category.products) ? category.products : [];
  const total = category.meta?.total ?? products.length;
  const hasActiveFilters = hasFacetFilter(sp);
  const categoryPath = `/categories/${category.slug.toLowerCase()}`;
  const pagePath = subcategory ? `${categoryPath}/${subcategory.slug.toLowerCase()}` : categoryPath;

  const crumbs: BreadcrumbItem[] = [
    { label: 'Categories', href: '/categories' },
    ...(subcategory
      ? [{ label: category.name, href: categoryPath }, { label: subcategory.name }]
      : [{ label: category.name }]),
  ];

  const heroName = subcategory ? subcategory.name : category.name;
  const heroDescription = subcategory
    ? subcategory.description ?? `${subcategory.name} from our ${category.name.trim()} range.`
    : category.description;

  let jsonLd: Record<string, unknown> | null = null;
  try {
    jsonLd = categoryJsonLd({
      name: heroName,
      path: pagePath,
      description: heroDescription ?? null,
      imageUrl: (subcategory?.imageUrl ?? category.imageUrl) ?? null,
      products,
      totalProducts: total,
    });
  } catch {
    jsonLd = null;
  }

  return (
    <div className={plpStyles.page}>
      <div className={plpStyles.inner}>
        {jsonLd ? <JsonLd data={jsonLd} /> : null}
        <div className={plpStyles.crumbs}>
          <Breadcrumbs items={crumbs} withJsonLd currentPath={pagePath} />
        </div>
        {category.exploreCanonicalPath && !subcategory ? (
          <p className="mb-3 text-sm text-muted-foreground">
            Curated experience:{' '}
            <Link href={category.exploreCanonicalPath} className="font-medium text-trust-700 hover:underline">
              Explore {category.name} →
            </Link>
          </p>
        ) : null}

        <CategoryHero
          name={heroName}
          description={heroDescription}
          productCount={total}
          subcategories={category.subcategories}
          categorySlug={category.slug.toLowerCase()}
          activeSubcategorySlug={subcategory?.slug ?? null}
          isFeatured={Boolean(category.isFeatured)}
        />

        <Suspense fallback={<div className="mb-3 h-11" aria-hidden />}>
          <PlpToolbar facets={facets} />
        </Suspense>

        {/* Desktop split: sidebar + main */}
        <div className={plpStyles.plpLayout}>
          <aside className={plpStyles.sidebarCol} aria-label="Product filters">
            {/* Reads the query string: on a cached (ISR) category page that
                only works in the browser, and without its own boundary the
                bail-out would take the whole listing client-side with it. */}
            <Suspense fallback={null}>
              <FilterSidebar brands={facets.brands} ages={facets.ages} />
            </Suspense>
          </aside>

          <div className={plpStyles.mainCol}>
            <Suspense fallback={null}>
              <ActiveFilters brands={facets.brands} ages={facets.ages} />
            </Suspense>
            <div className={plpStyles.gridWrap}>
              {products.length > 0 ? (
                <ProductListingLoadMore
                  initialProducts={products}
                  page={category.meta?.page ?? filters.page ?? 1}
                  limit={category.meta?.limit ?? PRODUCTS_PER_PAGE}
                  total={total}
                  source={{ kind: 'category', slug }}
                  filters={batchFilters}
                  pathname={pagePath}
                  searchParams={sp}
                  variant="catalog"
                />
              ) : (
                <EmptyState
                  title="No toys found"
                  description={
                    subcategory
                      ? `We're still stocking ${subcategory.name}. Browse the full ${category.name.trim()} range meanwhile.`
                      : 'Try removing some filters, or explore another category.'
                  }
                  actionLabel={hasActiveFilters ? 'Clear filters' : subcategory ? `All ${category.name.trim()}` : 'Browse all toys'}
                  actionHref={hasActiveFilters ? pagePath : subcategory ? categoryPath : '/products'}
                />
              )}
            </div>
          </div>
        </div>

        <CategorySeoFooter
          category={{ id: category.id, name: category.name, slug: category.slug.toLowerCase() }}
          subcategory={subcategory ? { name: subcategory.name, slug: subcategory.slug.toLowerCase() } : null}
          subcategories={category.subcategories ?? []}
          products={products}
          allCategories={allCategories}
          showGuide={!subcategory && !hasActiveFilters && parsePage(sp.page) === 1}
        />
      </div>
    </div>
  );
}
