import Link from 'next/link';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { catalogApi, discoveryApi, searchApi } from '@/lib/api';
import { PageHeader } from '@/components/common/PageHeader';
import { ProductListing } from '@/components/products/ProductListing';
import { ProductViewToggle } from '@/components/products/ProductViewToggle';
import { ActiveFilters } from '@/components/products/ActiveFilters';
import { SearchFilterBar } from '@/components/search/SearchFilterBar';
import { ProductGridSkeleton } from '@/components/products/card/ProductCardSkeleton';
import { SearchBar } from '@/components/search/SearchBar';
import { EmptyState } from '@/components/common/EmptyState';
import { SearchTracker } from '@/components/analytics/SearchTracker';
import { AGE_BANDS } from '@/lib/navigation';
import { searchMeta } from '@/lib/seo-engine';
import type { SearchFilters } from '@/lib/api-types';

interface SearchPageProps {
  searchParams: Promise<{
    q?: string;
    sort?: string;
    brand?: string;
    minPrice?: string;
    maxPrice?: string;
    inStock?: string;
  }>;
}

async function loadBrandFacet() {
  try {
    const res = await catalogApi.getBrands();
    return (res.data ?? [])
      .filter((b) => b.slug && b.name)
      .slice(0, 40)
      .map((b) => ({ slug: b.slug, name: b.name }));
  } catch {
    return [];
  }
}

// Search result metadata. Like every other page here it emits index,follow.
export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const { q } = await searchParams;
  return searchMeta(q?.trim());
}

// Search supports a couple of values category/products don't (relevance,
// trending) — kept as its own list, but wording matches the shared
// vocabulary in lib/product-sort.ts for every option the two have in common.
const SORT_OPTIONS: { value: SearchFilters['sort']; label: string }[] = [
  { value: 'relevance', label: 'Recommended' },
  { value: 'popularity', label: 'Bestsellers' },
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'rating', label: 'Customer Rating' },
  { value: 'trending', label: 'Trending' },
];

function SearchSortBar({
  query,
  sort,
  brands,
}: {
  query: string;
  sort?: string;
  brands: Array<{ slug: string; name: string }>;
}) {
  const active = sort ?? 'relevance';
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2">
        {SORT_OPTIONS.map((opt) => (
          <Link
            key={opt.value}
            href={`/search?q=${encodeURIComponent(query)}${opt.value !== 'relevance' ? `&sort=${opt.value}` : ''}`}
            className={`rounded-full border px-3 py-1 text-sm transition-colors ${
              active === opt.value ? 'border-primary bg-primary/5 font-medium' : 'hover:bg-muted'
            }`}
          >
            {opt.label}
          </Link>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <SearchFilterBar brands={brands} />
        <ProductViewToggle />
      </div>
    </div>
  );
}

async function SearchResults({
  query,
  sort,
  brand,
  minPrice,
  maxPrice,
  inStock,
}: {
  query: string;
  sort?: string;
  brand?: string;
  minPrice?: string;
  maxPrice?: string;
  inStock?: string;
}) {
  const brands = await loadBrandFacet();

  try {
    const res = await searchApi.search(query, {
      sort: (sort as SearchFilters['sort']) ?? 'relevance',
      brand: brand || undefined,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      inStock: inStock === '1' ? true : undefined,
      limit: 24,
    });
    const results = res.data;
    if (!results) {
      return (
        <EmptyState
          title={`No results for "${query}"`}
          description="Check the spelling, try a shorter word, or browse by category below."
          actionLabel="Browse all categories"
          actionHref="/categories"
        />
      );
    }

    return (
      <div className="space-y-8">
        <SearchTracker term={query} resultCount={results.products.length} />
        <div>
          <SearchSortBar query={query} sort={sort} brands={brands} />
          <ActiveFilters brands={brands} />
        </div>
        {results.total > 0 && (
          <p className="text-sm text-muted-foreground">
            {results.total} result{results.total !== 1 ? 's' : ''}
            {results.latencyMs != null && ` · ${results.latencyMs}ms`}
          </p>
        )}
        {results.products.length > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-semibold">Products</h2>
            <ProductListing products={results.products} />
          </section>
        )}
        {results.categories.length > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-semibold">Categories</h2>
            <div className="flex flex-wrap gap-2">
              {results.categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/categories/${cat.slug}`}
                  className="rounded-full border px-4 py-2 text-sm hover:bg-muted"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </section>
        )}
        {results.brands.length > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-semibold">Brands</h2>
            <div className="flex flex-wrap gap-2">
              {results.brands.map((brand) => (
                <Link
                  key={brand.id}
                  href={`/brands/${brand.slug}`}
                  className="rounded-full border px-4 py-2 text-sm hover:bg-muted"
                >
                  {brand.name}
                </Link>
              ))}
            </div>
          </section>
        )}
        {(results.collections?.length ?? 0) > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-semibold">Collections</h2>
            <div className="flex flex-wrap gap-2">
              {results.collections!.map((c) => (
                <Link
                  key={c.id}
                  href={`/collections/${c.slug}`}
                  className="rounded-full border px-4 py-2 text-sm hover:bg-muted"
                >
                  {c.name}
                </Link>
              ))}
            </div>
          </section>
        )}
        {(results.blogs?.length ?? 0) > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-semibold">Blog</h2>
            <div className="flex flex-wrap gap-2">
              {results.blogs!.map((b) => (
                <Link
                  key={b.id}
                  href={`/blog/${b.slug}`}
                  className="rounded-full border px-4 py-2 text-sm hover:bg-muted"
                >
                  {b.title}
                </Link>
              ))}
            </div>
          </section>
        )}
        {results.products.length === 0 &&
          results.categories.length === 0 &&
          results.brands.length === 0 &&
          (results.collections?.length ?? 0) === 0 &&
          (results.blogs?.length ?? 0) === 0 && (
            <ZeroResultRecovery query={query} trending={results.trending} />
          )}
      </div>
    );
  } catch {
    return <EmptyState title="Search unavailable" description="Please try again later." />;
  }
}

async function ZeroResultRecovery({ query, trending }: { query: string; trending?: string[] }) {
  const navRes = await discoveryApi.getNav();
  const interests = navRes.data?.interest?.slice(0, 4) ?? [];

  return (
    <div className="space-y-8">
      <EmptyState
        title={`No results for "${query}"`}
        description="Check the spelling, try a shorter word, or browse by category below."
        actionLabel="Browse all categories"
        actionHref="/categories"
      />
      <section>
        <h2 className="mb-4 text-lg font-semibold">Explore by age</h2>
        <div className="flex flex-wrap gap-2">
          {AGE_BANDS.map((age) => (
            <Link key={age.href} href={age.href} className="rounded-full border px-4 py-2 text-sm hover:bg-muted">
              {age.emoji} {age.label}
            </Link>
          ))}
        </div>
      </section>
      {interests.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-semibold">Popular interests</h2>
          <div className="flex flex-wrap gap-2">
            {interests.map((item) => (
              <Link
                key={item.id}
                href={`/explore/interest/${item.slug}`}
                className="rounded-full border px-4 py-2 text-sm hover:bg-muted"
              >
                {item.emoji} {item.name}
              </Link>
            ))}
          </div>
        </section>
      )}
      {(trending?.length ?? 0) > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-semibold">Trending searches</h2>
          <div className="flex flex-wrap gap-2">
            {trending!.map((t) => (
              <Link
                key={t}
                href={`/search?q=${encodeURIComponent(t)}`}
                className="rounded-full border px-4 py-2 text-sm hover:bg-muted"
              >
                {t}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const { q, sort, brand, minPrice, maxPrice, inStock } = await searchParams;
  const query = q?.trim() ?? '';

  return (
    <ShopContainer>
      <PageHeader title="Search" />
      <div className="mb-8 max-w-xl">
        <SearchBar />
      </div>
      {query ? (
        <Suspense fallback={<ProductGridSkeleton count={4} />}>
          <SearchResults query={query} sort={sort} brand={brand} minPrice={minPrice} maxPrice={maxPrice} inStock={inStock} />
        </Suspense>
      ) : (
        <p className="text-muted-foreground">Enter a search term to find toys.</p>
      )}
    </ShopContainer>
  );
}
