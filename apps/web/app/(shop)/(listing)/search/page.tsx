import Link from 'next/link';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { catalogApi, discoveryApi, searchApi } from '@/lib/api';
import { ProductListing } from '@/components/products/ProductListing';
import { ProductViewToggle } from '@/components/products/ProductViewToggle';
import { ActiveFilters } from '@/components/products/ActiveFilters';
import { SearchFilterBar } from '@/components/search/SearchFilterBar';
import { ProductGridSkeleton } from '@/components/products/card/ProductCardSkeleton';
import { SearchBar } from '@/components/search/SearchBar';
import { EmptyState } from '@/components/common/EmptyState';
import { SearchTracker } from '@/components/analytics/SearchTracker';
import { SearchResultsClickTracker } from '@/components/search/SearchResultsClickTracker';
import {
  SearchNotices,
  SearchPagination,
  SearchRefinements,
  SearchUnavailable,
} from '@/components/search/SearchResultsParts';
import { AGE_BANDS } from '@/lib/navigation';
import { searchMeta } from '@/lib/seo-engine';
import type { SearchFilters, SearchResult } from '@/lib/api-types';
import {
  buildSearchHref,
  pageNumber,
  priceParam,
  readSearchParams,
  type SearchParamsState,
} from '@/lib/search/search-url';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 24;

interface SearchPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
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

// Search result pages are always noindex (seo-engine ALWAYS_NOINDEX) and
// disallowed in robots.txt: an unbounded URL space, not landing pages.
export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const { q } = readSearchParams(await searchParams);
  return searchMeta(q?.trim());
}

// Search supports a couple of values category/products don't (relevance,
// trending) — kept as its own list, but wording matches the shared
// vocabulary in lib/product-sort.ts for every option the two have in common.
const SORT_OPTIONS: { value: NonNullable<SearchFilters['sort']>; label: string }[] = [
  { value: 'relevance', label: 'Most relevant' },
  { value: 'popularity', label: 'Bestsellers' },
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'rating', label: 'Customer Rating' },
];
const SORT_VALUES = new Set<string>(SORT_OPTIONS.map((o) => o.value));

function SearchSortBar({ state, brands }: { state: SearchParamsState; brands: Array<{ slug: string; name: string }> }) {
  const active = state.sort && SORT_VALUES.has(state.sort) ? state.sort : 'relevance';
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Sort results" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ul className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
          {SORT_OPTIONS.map((opt) => (
            <li key={opt.value}>
              <Link
                href={buildSearchHref(state, { sort: opt.value })}
                aria-current={active === opt.value ? 'true' : undefined}
                className={cn(
                  'inline-flex min-h-9 items-center whitespace-nowrap rounded-full border px-3 text-sm transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
                  active === opt.value ? 'border-primary bg-primary/5 font-medium' : 'hover:bg-muted',
                )}
              >
                {opt.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex items-center gap-2">
        <SearchFilterBar brands={brands} />
        <ProductViewToggle />
      </div>
    </div>
  );
}

async function SearchResults({ state }: { state: SearchParamsState }) {
  const query = state.q!.trim();
  const page = pageNumber(state.page);
  const [brands, outcome] = await Promise.all([
    loadBrandFacet(),
    searchApi
      .search(query, {
        sort: state.sort && SORT_VALUES.has(state.sort) ? (state.sort as SearchFilters['sort']) : 'relevance',
        brand: state.brand || undefined,
        category: state.category || undefined,
        minPrice: priceParam(state.minPrice),
        maxPrice: priceParam(state.maxPrice),
        inStock: state.inStock === '1' ? true : undefined,
        exact: state.exact === '1' ? true : undefined,
        limit: PAGE_SIZE,
        page,
      })
      .then((res) => ({ ok: true as const, data: res.data }))
      .catch(() => ({ ok: false as const, data: null })),
  ]);

  // An engine failure is not "no results": say the search is unavailable.
  if (!outcome.ok || !outcome.data) return <SearchUnavailable query={query} />;
  const results: SearchResult = outcome.data;
  const totalPages = Math.max(results.totalPages ?? Math.ceil(results.total / PAGE_SIZE), 1);
  const shownQuery = results.correction?.mode === 'auto' ? results.correction.corrected : query;
  const offset = (page - 1) * PAGE_SIZE;
  const from = results.total ? offset + 1 : 0;
  const to = offset + results.products.length;

  return (
    <div className="space-y-6">
      <SearchTracker term={shownQuery} resultCount={results.total} />
      <SearchNotices results={results} state={state} />
      <div className="space-y-3">
        <SearchSortBar state={state} brands={brands} />
        <SearchRefinements results={results} state={state} />
        <ActiveFilters brands={brands} />
      </div>

      {results.products.length > 0 ? (
        <section aria-labelledby="search-products-heading" className="space-y-4">
          <h2 id="search-products-heading" className="text-sm text-muted-foreground" aria-live="polite">
            {results.total === 1
              ? '1 result'
              : `Showing ${from}–${to} of ${results.total.toLocaleString('en-IN')} results`}
            {' '}for <span className="font-semibold text-surface-ink">&ldquo;{shownQuery}&rdquo;</span>
          </h2>
          <SearchResultsClickTracker
            query={shownQuery}
            offset={offset}
            products={results.products.map((p) => ({ id: p.id, slug: p.slug }))}
          >
            <ProductListing products={results.products} />
          </SearchResultsClickTracker>
          <SearchPagination page={page} totalPages={totalPages} state={state} />
        </section>
      ) : page > 1 && results.total > 0 ? (
        <EmptyState
          title="No more results"
          description={`There are ${results.total} results for “${shownQuery}”.`}
          actionLabel="Back to the first page"
          actionHref={buildSearchHref(state, { page: null })}
        />
      ) : (
        <ZeroResultRecovery query={query} state={state} trending={results.trending} hasFilters={!!(state.brand || state.category || state.minPrice || state.maxPrice || state.inStock)} />
      )}

      {page === 1 && results.brands.length > 0 ? (
        <section>
          <h2 className="mb-3 text-base font-semibold">Brands</h2>
          <div className="flex flex-wrap gap-2">
            {results.brands.map((brand) => (
              <Link key={brand.id} href={`/brands/${brand.slug}`} className="rounded-full border px-4 py-2 text-sm hover:bg-muted">
                {brand.name}
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      {page === 1 && (results.collections?.length ?? 0) > 0 ? (
        <section>
          <h2 className="mb-3 text-base font-semibold">Collections</h2>
          <div className="flex flex-wrap gap-2">
            {results.collections!.map((c) => (
              <Link key={c.id} href={`/collections/${c.slug}`} className="rounded-full border px-4 py-2 text-sm hover:bg-muted">
                {c.name}
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      {page === 1 && (results.blogs?.length ?? 0) > 0 ? (
        <section>
          <h2 className="mb-3 text-base font-semibold">From the blog</h2>
          <div className="flex flex-wrap gap-2">
            {results.blogs!.map((b) => (
              <Link key={b.id} href={`/blog/${b.slug}`} className="rounded-full border px-4 py-2 text-sm hover:bg-muted">
                {b.title}
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

async function ZeroResultRecovery({
  query,
  state,
  trending,
  hasFilters,
}: {
  query: string;
  state: SearchParamsState;
  trending?: string[];
  hasFilters: boolean;
}) {
  const navRes = await discoveryApi.getNav().catch(() => null);
  const interests = navRes?.data?.interest?.slice(0, 4) ?? [];

  return (
    <div className="space-y-8">
      <EmptyState
        title={`No results for “${query}”`}
        description={
          hasFilters
            ? 'Nothing matches with the current filters. Try removing a filter.'
            : 'Check the spelling, try a shorter or more general word, or browse below.'
        }
        actionLabel={hasFilters ? 'Clear filters' : 'Browse all categories'}
        actionHref={hasFilters ? buildSearchHref({ q: state.q, sort: state.sort }) : '/categories'}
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
          <h2 className="mb-4 text-lg font-semibold">Popular searches</h2>
          <div className="flex flex-wrap gap-2">
            {trending!.map((t) => (
              <Link key={t} href={buildSearchHref({}, { q: t })} className="rounded-full border px-4 py-2 text-sm hover:bg-muted">
                {t}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading results">
      <div className="flex gap-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-9 w-28 animate-pulse rounded-full bg-surface-mist motion-reduce:animate-none" />
        ))}
      </div>
      <ProductGridSkeleton count={8} />
    </div>
  );
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const state = readSearchParams(await searchParams);
  const query = state.q?.trim() ?? '';

  return (
    <ShopContainer>
      <div className="mb-6 space-y-4">
        <h1 className="font-display text-2xl font-bold text-surface-ink sm:text-3xl">
          {query ? (
            <>
              Results for <span className="break-words">&ldquo;{query}&rdquo;</span>
            </>
          ) : (
            'Search'
          )}
        </h1>
        <div className="max-w-xl">
          <SearchBar key={query} defaultValue={query} />
        </div>
      </div>
      {query ? (
        // Keyed on the full URL state so every change shows the skeleton
        // instead of the previous page's results.
        <Suspense key={JSON.stringify(state)} fallback={<ResultsSkeleton />}>
          <SearchResults state={state} />
        </Suspense>
      ) : (
        <p className="text-muted-foreground">Enter a search term to find toys.</p>
      )}
    </ShopContainer>
  );
}
