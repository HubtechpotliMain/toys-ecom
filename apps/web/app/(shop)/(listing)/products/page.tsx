import { Suspense } from 'react';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { FilterSidebar } from '@/components/products/FilterSidebar';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import type { Metadata } from 'next';
import { catalogApi, discoveryApi } from '@/lib/api';
import { PageHeader } from '@/components/common/PageHeader';
import { ProductListingLoadMore } from '@/components/products/ProductListingLoadMore';
import { ProductFilters } from '@/components/products/ProductFilters';
import { ActiveFilters } from '@/components/products/ActiveFilters';
import { ProductGridSkeleton } from '@/components/products/card/ProductCardSkeleton';
import { EmptyState } from '@/components/common/EmptyState';
import { buildMetadata } from '@/lib/seo-engine';
import type { ProductFilter } from '@repo/types';

const PRODUCTS_PER_PAGE = 24;

interface ProductsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(raw: string | string[] | undefined): string | undefined {
  return Array.isArray(raw) ? raw[0] : raw || undefined;
}

function parsePage(raw: string | string[] | undefined): number {
  const n = Number(firstParam(raw));
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

export async function generateMetadata({ searchParams }: ProductsPageProps): Promise<Metadata> {
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const hasFacetFilter = Boolean(
    firstParam(sp.category) ||
      firstParam(sp.brand) ||
      firstParam(sp.q) ||
      firstParam(sp.age) ||
      firstParam(sp.minPrice) ||
      firstParam(sp.maxPrice) ||
      firstParam(sp.discount) ||
      firstParam(sp.inStock) ||
      firstParam(sp.sort),
  );

  // A facet view canonicalises to the unfiltered listing AND is served
  // `noindex,follow` (Nov 2026 SEO brief): its links are still followed, so
  // products stay discoverable, but the view itself never competes with
  // /products. Pagination is not a facet: page N is self-canonical.
  const title =
    page > 1 && !hasFacetFilter
      ? `All Toys – Buy Kids Toys Online in India – Page ${page}`
      : 'All Toys – Buy Kids Toys Online in India';
  const description =
    'Browse every toy at Khilona Junction: educational, diecast, remote control, soft toys, puzzles and outdoor play for all ages, delivered across India.';
  return buildMetadata(
    {
      pageType: 'page',
      title,
      description,
      canonicalPath: hasFacetFilter || page === 1 ? '/products' : `/products?page=${page}`,
      facetView: hasFacetFilter,
    },
    { title, description },
  );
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

async function ProductsList({
  searchParams,
  page,
}: {
  searchParams: Record<string, string | string[] | undefined>;
  page: number;
}) {
  const minPriceRaw = firstParam(searchParams.minPrice);
  const maxPriceRaw = firstParam(searchParams.maxPrice);
  const minPrice = minPriceRaw ? Number(minPriceRaw) : undefined;
  const maxPrice = maxPriceRaw ? Number(maxPriceRaw) : undefined;

  const filters: ProductFilter & { page?: number; discount?: string; inStock?: boolean } = {
    category: firstParam(searchParams.category),
    brand: firstParam(searchParams.brand),
    sort: (searchParams.sort as ProductFilter['sort']) ?? 'newest',
    q: firstParam(searchParams.q),
    age: firstParam(searchParams.age),
    minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
    maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
    discount: firstParam(searchParams.discount),
    inStock: firstParam(searchParams.inStock) === '1' ? true : undefined,
    limit: PRODUCTS_PER_PAGE,
    page,
  };

  const { page: _page, limit: _limit, ...batchFilters } = filters;

  try {
    const res = await catalogApi.getProducts(filters);
    const products = res.data ?? [];
    const total = res.meta?.total ?? products.length;

    if (products.length === 0) {
      return <EmptyState title="No products found" description="Try adjusting your filters or search terms." />;
    }

    return (
      <ProductListingLoadMore
        initialProducts={products}
        page={res.meta?.page ?? page}
        limit={res.meta?.limit ?? PRODUCTS_PER_PAGE}
        total={total}
        source={{ kind: 'products' }}
        filters={batchFilters}
        pathname="/products"
        searchParams={searchParams}
      />
    );
  } catch {
    return (
      <EmptyState
        title="Unable to load products"
        description="Please check your connection and try again."
      />
    );
  }
}

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const params = await searchParams;
  const page = parsePage(params.page);
  // Previously never fetched — FilterSidebar/ProductFilters silently rendered
  // with zero brand/age checkboxes on this page (defaulted to `[]`) even
  // though the exact same components show full facets on /categories/[slug].
  const facets = await loadFacets();

  return (
    <ShopContainer>
      <div className="py-4">
        <Breadcrumbs
          items={[
            { label: 'All Products', href: '/products' }
          ]}
        />
      </div>

      <PageHeader title="All Products" description="Discover our complete toy collection" />

      <div className="mb-6 lg:mb-0">
        {/* The bar reads the URL, so it is drawn after the page arrives. Its
            place is held meanwhile (62px on phones: 44px buttons, padding and
            borders; 57px on desktop), or the whole list drops by its height a
            few seconds after load (measured: 86px, CLS 0.06 on every load). */}
        <Suspense fallback={<div aria-hidden className="h-[62px] lg:h-[57px]" />}>
          <ProductFilters brands={facets.brands} ages={facets.ages} />
        </Suspense>
      </div>

      {/*
        Same two-column shape the category PLP uses (see
        components/category/category-plp.module.css): a fixed 260px rail and a
        `minmax(0, 1fr)` main column.

        This used to be `flex gap-6` with an unsized sidebar (`width: 100%`)
        next to a `flex-1` main column. Nothing pinned the split — the sidebar
        asked for the full row and the grid only held its ground because the
        product card's clamped title gave it a wide min-content floor. Remove
        the clamp and the sidebar swallowed ~80% of the row, wrapping titles
        one character per line. An explicit track sizes the rail directly, and
        `minmax(0, …)` stops the grid's content from feeding back into it.

        Below lg the rail is hidden: the filter bar above opens the same
        filters in a drawer, and the sidebar was otherwise rendering as a
        squashed strip beside the product grid on phones.
      */}
      <div className="mt-4 lg:mt-6 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-6">
        <aside className="hidden lg:block" aria-label="Product filters">
          <Suspense fallback={null}>
            <FilterSidebar brands={facets.brands} ages={facets.ages} />
          </Suspense>
        </aside>

        <div className="min-w-0">
          <Suspense fallback={null}>
            <ActiveFilters brands={facets.brands} ages={facets.ages} />
          </Suspense>
          <Suspense fallback={<ProductGridSkeleton />}>
            <ProductsList searchParams={params} page={page} />
          </Suspense>
        </div>
      </div>
    </ShopContainer>
  );
}
