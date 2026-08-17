import { Suspense } from 'react';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { FilterSidebar } from '@/components/products/FilterSidebar';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import type { Metadata } from 'next';
import { catalogApi, discoveryApi } from '@/lib/api';
import { PageHeader } from '@/components/common/PageHeader';
import { ProductListing } from '@/components/products/ProductListing';
import { ProductFilters } from '@/components/products/ProductFilters';
import { ActiveFilters } from '@/components/products/ActiveFilters';
import { ProductGridSkeleton } from '@/components/products/card/ProductCardSkeleton';
import { EmptyState } from '@/components/common/EmptyState';
import { CategoryPagination } from '@/components/category';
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
      firstParam(sp.inStock),
  );

  // Filtered/searched views duplicate the dedicated category/brand/search pages —
  // keep them out of the index but still crawlable so filters remain discoverable.
  // The unfiltered listing is indexable; only page 1 is treated as canonical for it.
  return buildMetadata({
    pageType: 'page',
    title: 'All Products',
    description: 'Browse our full collection of quality toys for kids of all ages.',
    canonicalPath: page > 1 ? `/products?page=${page}` : '/products',
    noindex: hasFacetFilter,
  }, { title: 'All Products', description: 'Browse our full collection of quality toys for kids of all ages.' });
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

  try {
    const res = await catalogApi.getProducts(filters);
    const products = res.data ?? [];
    const total = res.meta?.total ?? products.length;

    if (products.length === 0) {
      return <EmptyState title="No products found" description="Try adjusting your filters or search terms." />;
    }

    return (
      <>
        <ProductListing products={products} />
        <CategoryPagination
          page={res.meta?.page ?? page}
          limit={res.meta?.limit ?? PRODUCTS_PER_PAGE}
          total={total}
          searchParams={searchParams}
        />
      </>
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
            { label: 'Home', href: '/' },
            { label: 'All Products', href: '/products' }
          ]}
        />
      </div>

      <PageHeader title="All Products" description="Discover our complete toy collection" />

      <div className="mb-6 lg:mb-0">
        <Suspense fallback={null}>
          <ProductFilters brands={facets.brands} ages={facets.ages} />
        </Suspense>
      </div>

      <div className="flex gap-6 lg:mt-6">
        <Suspense fallback={null}>
          <FilterSidebar brands={facets.brands} ages={facets.ages} />
        </Suspense>

        <div className="flex-1">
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
