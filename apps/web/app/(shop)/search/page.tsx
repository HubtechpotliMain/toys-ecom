import Link from 'next/link';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { catalogApi, discoveryApi } from '@/lib/api';
import { PageHeader } from '@/components/common/PageHeader';
import { ProductGrid } from '@/components/products/ProductGrid';
import { ProductGridSkeleton } from '@/components/common/LoadingSkeleton';
import { SearchBar } from '@/components/search/SearchBar';
import { EmptyState } from '@/components/common/EmptyState';
import { AGE_BANDS } from '@/lib/navigation';

export const metadata: Metadata = {
  title: 'Search',
  description: 'Search for toys, categories, and brands.',
};

interface SearchPageProps {
  searchParams: Promise<{ q?: string }>;
}

async function SearchResults({ query }: { query: string }) {
  try {
    const res = await catalogApi.search(query);
    const results = res.data;
    if (!results) {
      return <EmptyState title="No results found" description={`No matches for "${query}"`} />;
    }

    return (
      <div className="space-y-8">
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
                  href={`/products?brand=${brand.slug}`}
                  className="rounded-full border px-4 py-2 text-sm hover:bg-muted"
                >
                  {brand.name}
                </Link>
              ))}
            </div>
          </section>
        )}
        {results.products.length === 0 &&
          results.categories.length === 0 &&
          results.brands.length === 0 && (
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
  const { q } = await searchParams;
  const query = q?.trim() ?? '';

  return (
    <ShopContainer>
      <PageHeader title="Search" />
      <div className="mb-8 max-w-xl">
        <SearchBar />
      </div>
      {query ? (
        <Suspense fallback={<ProductGridSkeleton count={4} />}>
          <SearchResults query={query} />
        </Suspense>
      ) : (
        <p className="text-muted-foreground">Enter a search term to find toys.</p>
      )}
    </ShopContainer>
  );
}
