import Link from 'next/link';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { discoveryApi, searchApi } from '@/lib/api';
import { getGuestId } from '@/lib/auth-server';
import { ProductListing } from '@/components/products/ProductListing';
import { ProductViewToggle } from '@/components/products/ProductViewToggle';
import { ProductGridSkeleton } from '@/components/products/card/ProductCardSkeleton';
import { EmptyState } from '@/components/common/EmptyState';
import { SearchTracker } from '@/components/analytics/SearchTracker';
import { SearchViewBeacon } from '@/components/analytics/FirstPartyBeacons';
import { SearchResultsClickTracker } from '@/components/search/SearchResultsClickTracker';
import {
  ActiveFilterChips,
  SearchNotices,
  SearchPagination,
  SearchUnavailable,
} from '@/components/search/SearchResultsParts';
import { SearchFilterSidebar } from '@/components/search/SearchFilterSidebar';
import { SearchMobileControls } from '@/components/search/SearchMobileControls';
import { SearchResultsHeading, SearchSortSelect } from '@/components/search/SearchToolbarClient';
import { AGE_BANDS } from '@/lib/navigation';
import { searchMeta } from '@/lib/seo-engine';
import type { SearchFilters, SearchResult } from '@/lib/api-types';
import { SORT_VALUES, activeFilterCount } from '@/lib/search/search-filters';
import {
  buildSearchHref,
  pageNumber,
  priceParam,
  readSearchParams,
  type SearchParamsState,
} from '@/lib/search/search-url';

const PAGE_SIZE = 24;

interface SearchPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

// Search result pages are always noindex (seo-engine ALWAYS_NOINDEX) and
// disallowed in robots.txt: an unbounded URL space, not landing pages.
export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const { q } = readSearchParams(await searchParams);
  return searchMeta(q?.trim());
}

async function SearchResults({ state }: { state: SearchParamsState }) {
  const query = state.q!.trim();
  const page = pageNumber(state.page);
  // The visitor's anonymous id: lets the API keep a staged rollout consistent
  // between this page and the dropdown (which sends it through the proxy).
  const guestId = await getGuestId().catch(() => null);
  const outcome = await searchApi
    .search(
      query,
      {
        sort:
          state.sort && SORT_VALUES.has(state.sort)
            ? (state.sort as SearchFilters['sort'])
            : 'relevance',
        brand: state.brand || undefined,
        category: state.category || undefined,
        age: state.age || undefined,
        minPrice: priceParam(state.minPrice),
        maxPrice: priceParam(state.maxPrice),
        inStock: state.inStock === '1' ? true : undefined,
        exact: state.exact === '1' ? true : undefined,
        limit: PAGE_SIZE,
        page,
      },
      { guestId },
    )
    .then((res) => ({ ok: true as const, data: res.data }))
    .catch(() => ({ ok: false as const, data: null }));

  // An engine failure is not "no results": say the search is unavailable.
  if (!outcome.ok || !outcome.data) {
    return (
      <>
        <SearchResultsHeading focusKey={JSON.stringify(state)} query={query}>
          Results for <span className="break-words">“{query}”</span>
        </SearchResultsHeading>
        <div className="mt-6">
          <SearchUnavailable query={query} />
        </div>
      </>
    );
  }

  const results: SearchResult = outcome.data;
  const totalPages = Math.max(results.totalPages ?? Math.ceil(results.total / PAGE_SIZE), 1);
  const shownQuery = results.correction?.mode === 'auto' ? results.correction.corrected : query;
  const offset = (page - 1) * PAGE_SIZE;
  const from = results.total ? offset + 1 : 0;
  const to = offset + results.products.length;
  const categories = results.facets?.categories ?? [];
  const categoryName = categories.find((c) => c.slug === state.category)?.name ?? null;
  const filtered = activeFilterCount(state) > 0;
  const countText =
    results.total === 0
      ? 'No results'
      : results.total === 1
        ? '1 result'
        : `${results.total.toLocaleString('en-IN')} results`;

  return (
    <>
      <SearchTracker term={shownQuery} resultCount={results.total} />
      <SearchViewBeacon searchId={results.searchId} total={results.total} />
      <header className="space-y-1">
        <SearchResultsHeading focusKey={JSON.stringify(state)} query={query}>
          Results for <span className="break-words">“{shownQuery}”</span>
        </SearchResultsHeading>
        <p className="text-mp-md text-mp-text-secondary" aria-live="polite">
          {countText}
          {results.intent?.labels?.length ? <> · {results.intent.labels.join(' · ')}</> : null}
        </p>
      </header>

      <div className="mt-3">
        <SearchNotices results={results} state={state} />
      </div>

      <div className="mt-4 lg:grid lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-8">
        <aside className="hidden lg:block">
          <SearchFilterSidebar state={state} categories={categories} />
        </aside>

        <div className="min-w-0 space-y-4">
          <SearchMobileControls state={state} categories={categories} />

          <div className="hidden items-center justify-between gap-4 border-b border-mp-border pb-3 lg:flex">
            <p className="text-mp-md text-mp-text-secondary">
              {results.total > 0 ? (
                <>
                  Showing{' '}
                  <span className="font-semibold text-mp-text-primary">
                    {from}–{to}
                  </span>{' '}
                  of{' '}
                  <span className="font-semibold text-mp-text-primary">
                    {results.total.toLocaleString('en-IN')}
                  </span>
                </>
              ) : (
                'No products'
              )}
            </p>
            <div className="flex items-center gap-3">
              <SearchSortSelect state={state} />
              <ProductViewToggle />
            </div>
          </div>

          <ActiveFilterChips state={state} categoryName={categoryName} />

          {results.products.length > 0 ? (
            <section aria-label={`Products for ${shownQuery}`} className="space-y-6">
              <SearchResultsClickTracker
                query={shownQuery}
                offset={offset}
                searchId={results.searchId}
                products={results.products.map((p) => ({ id: p.id, slug: p.slug }))}
              >
                <ProductListing products={results.products} columns="with-sidebar" />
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
            <ZeroResultRecovery
              query={query}
              state={state}
              trending={results.trending}
              hasFilters={filtered}
            />
          )}
        </div>
      </div>
    </>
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
  const navRes = hasFilters ? null : await discoveryApi.getNav().catch(() => null);
  const interests = navRes?.data?.interest?.slice(0, 6) ?? [];
  const chip =
    'inline-flex min-h-10 items-center rounded-full border border-mp-border px-4 text-mp-md hover:bg-mp-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary';

  return (
    <div className="space-y-8">
      <EmptyState
        title={hasFilters ? 'No products match these filters' : `No results for “${query}”`}
        description={
          hasFilters
            ? 'Try removing a filter to see more products.'
            : 'Check the spelling, try a shorter or more general word, or explore below.'
        }
        actionLabel={hasFilters ? 'Clear filters' : 'Browse all categories'}
        actionHref={hasFilters ? buildSearchHref({ q: state.q, sort: state.sort }) : '/categories'}
      />
      {!hasFilters ? (
        <>
          <section>
            <h2 className="mb-3 text-mp-lg font-semibold">Shop by age</h2>
            <div className="flex flex-wrap gap-2">
              {AGE_BANDS.map((age) => (
                <Link key={age.href} href={age.href} className={chip}>
                  {age.emoji} {age.label}
                </Link>
              ))}
            </div>
          </section>
          {interests.length > 0 ? (
            <section>
              <h2 className="mb-3 text-mp-lg font-semibold">Popular interests</h2>
              <div className="flex flex-wrap gap-2">
                {interests.map((item) => (
                  <Link key={item.id} href={`/explore/interest/${item.slug}`} className={chip}>
                    {item.emoji} {item.name}
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
          {(trending?.length ?? 0) > 0 ? (
            <section>
              <h2 className="mb-3 text-mp-lg font-semibold">Popular searches</h2>
              <div className="flex flex-wrap gap-2">
                {trending!.map((t) => (
                  <Link key={t} href={buildSearchHref({}, { q: t })} className={chip}>
                    {t}
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function ResultsSkeleton({ query }: { query: string }) {
  return (
    <div aria-busy="true" aria-label="Loading results">
      <div className="space-y-2">
        <p className="font-display text-xl font-bold text-mp-text-primary sm:text-2xl">
          Results for <span className="break-words">“{query}”</span>
        </p>
        <div className="h-4 w-24 animate-pulse rounded bg-mp-surface-muted motion-reduce:animate-none" />
      </div>
      <div className="mt-6 lg:grid lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-8">
        <div className="hidden space-y-3 lg:block">
          {Array.from({ length: 8 }, (_, i) => (
            <div
              key={i}
              className="h-5 animate-pulse rounded bg-mp-surface-muted motion-reduce:animate-none"
            />
          ))}
        </div>
        <div className="space-y-4">
          <div className="h-12 animate-pulse rounded bg-mp-surface-muted motion-reduce:animate-none lg:h-10" />
          <ProductGridSkeleton count={8} />
        </div>
      </div>
    </div>
  );
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const state = readSearchParams(await searchParams);
  const query = state.q?.trim() ?? '';

  return (
    <ShopContainer>
      <div className="pb-10 pt-4 sm:pt-6">
        {query ? (
          // Keyed on the full URL state so every change shows the skeleton
          // instead of the previous page's results.
          <Suspense key={JSON.stringify(state)} fallback={<ResultsSkeleton query={query} />}>
            <SearchResults state={state} />
          </Suspense>
        ) : (
          <div className="space-y-2 py-10 text-center">
            <h1 className="font-display text-2xl font-bold text-mp-text-primary">
              Search Khilona Junction
            </h1>
            <p className="text-mp-text-secondary">
              Type a toy, character or age in the search box above.
            </p>
          </div>
        )}
      </div>
    </ShopContainer>
  );
}
