import Link from 'next/link';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { discoveryApi, searchApi } from '@/lib/api';
import { PageHeader } from '@/components/common/PageHeader';
import { ProductGrid } from '@/components/products/ProductGrid';
import { ProductGridSkeleton } from '@/components/products/card/ProductCardSkeleton';
import { SearchBar } from '@/components/search/SearchBar';
import { EmptyState } from '@/components/common/EmptyState';
import { AGE_BANDS } from '@/lib/navigation';
import { searchMeta } from '@/lib/seo-engine';
import type { SearchFilters } from '@/lib/api-types';

interface SearchPageProps {
  searchParams: Promise<{ q?: string; sort?: string }>;
}

// Internal search results are noindexed regardless of query — Google explicitly
// discourages indexing site-search result pages, and every ?q= value is a
// near-infinite, low-value duplicate of the underlying catalog.
export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const { q } = await searchParams;
  return searchMeta(q?.trim());
}

const SORT_OPTIONS: { value: SearchFilters['sort']; label: string }[] = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'popularity', label: 'Popular' },
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'rating', label: 'Top Rated' },
  { value: 'trending', label: 'Trending' },
];

function SearchSortBar({ query, sort }: { query: string; sort?: string }) {
  const active = sort ?? 'relevance';
  return (
    <div className="mb-6 flex flex-wrap gap-2">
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
  );
}

async function SearchResults({ query, sort }: { query: string; sort?: string }) {
  try {
    const res = await searchApi.search(query, {
      sort: (sort as SearchFilters['sort']) ?? 'relevance',
      limit: 24,
    });
    const results = res.data;
    if (!results) {
      return <EmptyState title="No results found" description={`No matches for "${query}"`} />;
    }

    return (
      <div className="space-y-8">
        <SearchSortBar query={query} sort={sort} />
        {results.total > 0 && (
          <p className="text-sm text-muted-foreground">
            {results.total} result{results.total !== 1 ? 's' : ''}
            {results.latencyMs != null && ` · ${results.latencyMs}ms`}
          </p>
        )}
        {results.products.length > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-semibold">Products</h2>
            <ProductGrid products={results.products} />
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
      <EmptyState title="No results found" description={`No matches for "${query}"`} />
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
  const { q, sort } = await searchParams;
  const query = q?.trim() ?? '';

  return (
    <ShopContainer>
      <PageHeader title="Search" />
      <div className="mb-8 max-w-xl">
        <SearchBar />
      </div>
      {query ? (
        <Suspense fallback={<ProductGridSkeleton count={4} />}>
          <SearchResults query={query} sort={sort} />
        </Suspense>
      ) : (
        <p className="text-muted-foreground">Enter a search term to find toys.</p>
      )}
    </ShopContainer>
  );
}
