import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { catalogApi, discoveryApi } from '@/lib/api';
import { ApiClientError } from '@/lib/api-client';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { CategoryHero, PlpToolbar, CategoryPagination } from '@/components/category';
import { ProductListing } from '@/components/products/ProductListing';
import { FilterSidebar } from '@/components/products/FilterSidebar';
import { ActiveFilters } from '@/components/products/ActiveFilters';
import { EmptyState } from '@/components/common/EmptyState';
import { JsonLd } from '@/components/seo/JsonLd';
import { categoryJsonLd, breadcrumbJsonLd, graphJsonLd } from '@/lib/json-ld';
import type { ProductFilter, SearchView } from '@repo/types';
import type { CategoryDetail } from '@/lib/api-types';
import { categoryMeta, fallbackMeta } from '@/lib/seo-engine';
import plpStyles from '@/components/category/category-plp.module.css';

export const revalidate = 300;

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params, searchParams }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const sp = await searchParams;
  const page = parsePage(sp.page);
  // `subcategory` is deliberately NOT in this list. It names a real
  // destination ("Rally Cars", "Soft Toys for Newborns") that shoppers search
  // for directly, so it gets its own canonical and its own title/description
  // below — unlike brand/age/price, which are refinements of whatever page
  // they are applied to.
  const hasFacetFilter = Boolean(
    firstParam(sp.brand) ||
      firstParam(sp.age) ||
      firstParam(sp.minPrice) ||
      firstParam(sp.maxPrice) ||
      firstParam(sp.discount) ||
      firstParam(sp.inStock),
  );
  const subcategorySlug = firstParam(sp.subcategory);
  // notFound() outside try-catch so it fires before streaming begins — same issue as products.
  let category;
  try {
    const res = await catalogApi.getCategory(slug);
    category = res.data;
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 404) notFound();
    return fallbackMeta('Category Not Found');
  }
  if (!category) notFound();

  // Resolved against the category's real subcategory list so an unknown or
  // hand-typed ?subcategory= value falls back to the parent's metadata rather
  // than minting a canonical for a page that does not exist.
  const subcategory =
    subcategorySlug
      ? (category.subcategories ?? []).find((sc) => sc.slug === subcategorySlug) ?? null
      : null;

  return categoryMeta({
    name: category.name,
    slug: category.slug,
    metaTitle: category.metaTitle ?? null,
    metaDescription: category.metaDescription ?? null,
    description: category.description ?? null,
    imageUrl: category.imageUrl ?? null,
    exploreCanonicalPath: category.exploreCanonicalPath ?? null,
    page,
    hasFacetFilter,
    subcategory: subcategory ? { name: subcategory.name, slug: subcategory.slug } : null,
  });
}

function parseSort(raw: string | string[] | undefined): ProductFilter['sort'] {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === 'popular' || value === 'price_asc' || value === 'price_desc' || value === 'newest') {
    return value;
  }
  return 'newest';
}

function firstParam(raw: string | string[] | undefined): string | undefined {
  if (Array.isArray(raw)) return raw[0];
  return raw || undefined;
}

function parseOptionalNumber(raw: string | string[] | undefined): number | undefined {
  const value = firstParam(raw);
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

const PRODUCTS_PER_PAGE = 40;

function parsePage(raw: string | string[] | undefined): number {
  const n = parseOptionalNumber(raw);
  return n && n >= 1 ? Math.floor(n) : 1;
}

async function loadCategory(
  slug: string,
  searchParams: Record<string, string | string[] | undefined>,
): Promise<CategoryDetail> {
  const filters: ProductFilter & { page?: number; discount?: string; inStock?: boolean; subcategory?: string } = {
    sort: parseSort(searchParams.sort),
    limit: PRODUCTS_PER_PAGE,
    page: parsePage(searchParams.page),
    brand: firstParam(searchParams.brand),
    age: firstParam(searchParams.age),
    minPrice: parseOptionalNumber(searchParams.minPrice),
    maxPrice: parseOptionalNumber(searchParams.maxPrice),
    discount: firstParam(searchParams.discount),
    inStock: firstParam(searchParams.inStock) === '1' ? true : undefined,
    subcategory: firstParam(searchParams.subcategory),
  };

  try {
    const res = await catalogApi.getCategory(slug, filters);
    if (!res.data) notFound();
    return res.data;
  } catch {
    notFound();
  }
}

async function loadFacets() {
  try {
    const [brandsRes, agesRes] = await Promise.all([
      catalogApi.getBrands(),
      discoveryApi.getByType('age'),
    ]);
    const brands = (brandsRes.data ?? [])
      .filter((b) => b.slug && b.name)
      .slice(0, 40)
      .map((b) => ({ slug: b.slug, name: b.name }));
    const ages = (agesRes.data ?? [])
      .filter((a) => a.slug && a.name)
      .map((a) => ({ slug: a.slug, name: a.name }));
    return { brands, ages };
  } catch {
    return { brands: [], ages: [] };
  }
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const { slug } = await params;
  const sp = await searchParams;

  const [category, facets] = await Promise.all([loadCategory(slug, sp), loadFacets()]);
  const products: SearchView[] = Array.isArray(category.products) ? category.products : [];
  const total = category.meta?.total ?? products.length;
  const hasActiveFilters = Boolean(
    firstParam(sp.brand) ||
      firstParam(sp.age) ||
      firstParam(sp.minPrice) ||
      firstParam(sp.maxPrice) ||
      firstParam(sp.discount) ||
      firstParam(sp.inStock) ||
      firstParam(sp.subcategory),
  );

  let jsonLd: Record<string, unknown> | null = null;
  try {
    const breadcrumbLd = breadcrumbJsonLd([
      { name: 'Categories', href: '/categories' },
      { name: category.name, href: `/categories/${category.slug}` },
    ]);
    jsonLd = graphJsonLd([
      categoryJsonLd({
        name: category.name,
        slug: category.slug,
        description: category.description ?? null,
        imageUrl: category.imageUrl ?? null,
        products,
      }),
      breadcrumbLd,
    ]);
  } catch {
    jsonLd = null;
  }

  return (
    <div className={plpStyles.page}>
      <div className={plpStyles.inner}>
        {jsonLd ? <JsonLd data={jsonLd} /> : null}
        <div className={plpStyles.crumbs}>
          <Breadcrumbs
            items={[
              { label: 'Categories', href: '/categories' },
              { label: category.name },
            ]}
          />
        </div>
        {category.exploreCanonicalPath ? (
          <p className="mb-3 text-sm text-muted-foreground">
            Curated experience:{' '}
            <Link
              href={category.exploreCanonicalPath}
              className="font-medium text-trust-700 hover:underline"
            >
              Explore {category.name} →
            </Link>
          </p>
        ) : null}

        <Suspense fallback={<div className="h-24" aria-hidden />}>
          <CategoryHero
            name={category.name}
            description={category.description}
            productCount={total}
            subcategories={category.subcategories}
            categorySlug={category.slug}
            isFeatured={Boolean(category.isFeatured)}
          />
        </Suspense>

        <Suspense fallback={<div className="mb-3 h-11" aria-hidden />}>
          <PlpToolbar facets={facets} />
        </Suspense>

        {/* Desktop split: sidebar + main */}
        <div className={plpStyles.plpLayout}>
          <aside className={plpStyles.sidebarCol} aria-label="Product filters">
            <FilterSidebar brands={facets.brands} ages={facets.ages} />
          </aside>

          <div className={plpStyles.mainCol}>
            <Suspense fallback={null}>
              <ActiveFilters brands={facets.brands} ages={facets.ages} />
            </Suspense>
            <div className={plpStyles.gridWrap}>
              {products.length > 0 ? (
                <ProductListing products={products} variant="catalog" />
              ) : (
                <EmptyState
                  title="No toys found"
                  description="Try removing some filters, or explore another category."
                  actionLabel={hasActiveFilters ? 'Clear filters' : 'Browse all toys'}
                  actionHref={hasActiveFilters ? `/categories/${category.slug}` : '/products'}
                />
              )}
            </div>

            {category.meta ? (
              <CategoryPagination
                page={category.meta.page}
                limit={category.meta.limit}
                total={category.meta.total}
                searchParams={sp}
              />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
