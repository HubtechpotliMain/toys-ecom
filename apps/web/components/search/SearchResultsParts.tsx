import Link from 'next/link';
import { ChevronLeft, ChevronRight, Info, SearchX, X } from 'lucide-react';
import type { SearchResult } from '@/lib/api-types';
import { buildSearchHref, type SearchParamsState } from '@/lib/search/search-url';
import { CorrectionLink } from '@/components/search/SearchResultsClickTracker';
import { cn } from '@/lib/utils';

const chip =
  'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500';

/**
 * What the engine did with the query, said plainly: a correction it applied
 * (with the way back to what was typed), one it only suggests, a partial
 * match, a brand the store does not carry, or a degraded engine.
 */
export function SearchNotices({ results, state }: { results: SearchResult; state: SearchParamsState }) {
  const notes: React.ReactNode[] = [];
  const c = results.correction;
  if (c?.mode === 'auto') {
    notes.push(
      <p key="auto">
        Showing results for <strong className="text-surface-ink">{c.corrected}</strong>.{' '}
        <span className="text-muted-foreground">
          Search instead for{' '}
          <Link
            href={buildSearchHref(state, { q: c.original, exact: '1' })}
            className="font-semibold text-joy-700 underline-offset-2 hover:underline"
          >
            {c.original}
          </Link>
        </span>
      </p>,
    );
  } else if (c?.mode === 'suggest') {
    notes.push(
      <p key="suggest">
        Did you mean{' '}
        <CorrectionLink href={buildSearchHref(state, { q: c.corrected })} query={c.original} corrected={c.corrected}>
          {c.corrected}
        </CorrectionLink>
        ?
        {c.resultCount ? <span className="text-muted-foreground"> ({c.resultCount} results)</span> : null}
      </p>,
    );
  }
  if (results.relaxed) {
    notes.push(
      <p key="relaxed" className="text-muted-foreground">
        No exact matches for &ldquo;{results.query}&rdquo; — these match some of your words.
      </p>,
    );
  }
  if (results.related?.length) {
    notes.push(
      <p key="related" className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground">We don&rsquo;t stock &ldquo;{results.query}&rdquo;. You might like:</span>
        {results.related.map((r) => (
          <Link key={r} href={buildSearchHref({}, { q: r })} className={cn(chip, 'border-joy-200 bg-joy-50 text-joy-800 hover:bg-joy-100')}>
            {r}
          </Link>
        ))}
      </p>,
    );
  }
  if (results.degraded) {
    notes.push(
      <p key="degraded" className="flex items-center gap-1.5 text-muted-foreground">
        <Info className="h-4 w-4 shrink-0" aria-hidden />
        Search is running in a simplified mode right now — spelling help may be limited.
      </p>,
    );
  }
  if (!notes.length) return null;
  return (
    <div className="space-y-2 rounded-friendly border border-mp-border bg-surface-mist/60 px-4 py-3 text-sm" role="status">
      {notes}
    </div>
  );
}

/** Category chips from the result facets, plus understood-intent chips. */
export function SearchRefinements({ results, state }: { results: SearchResult; state: SearchParamsState }) {
  const categories = results.facets?.categories ?? [];
  const active = state.category;
  const activeName = categories.find((c) => c.slug === active)?.name ?? active;
  const intent = results.intent?.labels ?? [];
  if (!categories.length && !active && !intent.length) return null;
  return (
    <div className="space-y-2">
      {intent.length ? (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Understood:</span>
          {intent.map((label) => (
            <span key={label} className={cn(chip, 'border-mp-border bg-mp-surface-base text-surface-ink')}>
              {label}
            </span>
          ))}
        </p>
      ) : null}
      {categories.length || active ? (
        // Horizontal scroll on phones instead of wrapping into a tall block.
        <nav aria-label="Filter by category" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <ul className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
            {active ? (
              <li>
                <Link
                  href={buildSearchHref(state, { category: null })}
                  className={cn(chip, 'border-joy-600 bg-joy-600 font-medium text-white hover:bg-joy-700')}
                  aria-label={`Remove category filter ${activeName}`}
                >
                  {activeName}
                  <X className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </li>
            ) : null}
            {categories
              .filter((c) => c.slug !== active)
              .slice(0, 10)
              .map((c) => (
                <li key={c.slug}>
                  <Link href={buildSearchHref(state, { category: c.slug })} className={cn(chip, 'border-mp-border hover:bg-muted')}>
                    {c.name}
                    {c.count > 0 ? <span className="text-xs text-muted-foreground">{c.count}</span> : null}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}

export function SearchPagination({ page, totalPages, state }: { page: number; totalPages: number; state: SearchParamsState }) {
  if (totalPages <= 1) return null;
  const last = Math.min(totalPages, 200);
  const window = [page - 2, page - 1, page, page + 1, page + 2].filter((p) => p >= 1 && p <= last);
  const cls = 'inline-flex h-10 min-w-10 items-center justify-center rounded-button border px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500';
  return (
    <nav aria-label="Search results pages" className="flex flex-wrap items-center justify-center gap-2 pt-4">
      {page > 1 ? (
        <Link href={buildSearchHref(state, { page: String(page - 1) })} className={cn(cls, 'border-mp-border hover:bg-muted')} rel="prev">
          <ChevronLeft className="h-4 w-4" aria-hidden />
          <span className="sr-only sm:not-sr-only sm:ml-1">Previous</span>
        </Link>
      ) : null}
      {window[0]! > 1 ? <span className="px-1 text-muted-foreground">…</span> : null}
      {window.map((p) =>
        p === page ? (
          <span key={p} aria-current="page" className={cn(cls, 'border-joy-600 bg-joy-600 text-white')}>
            {p}
          </span>
        ) : (
          <Link key={p} href={buildSearchHref(state, { page: String(p) })} className={cn(cls, 'border-mp-border hover:bg-muted')}>
            {p}
          </Link>
        ),
      )}
      {window[window.length - 1]! < last ? <span className="px-1 text-muted-foreground">…</span> : null}
      {page < last ? (
        <Link href={buildSearchHref(state, { page: String(page + 1) })} className={cn(cls, 'border-mp-border hover:bg-muted')} rel="next">
          <span className="sr-only sm:not-sr-only sm:mr-1">Next</span>
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      ) : null}
    </nav>
  );
}

export function SearchUnavailable({ query }: { query: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-friendly border border-mp-border px-6 py-12 text-center">
      <SearchX className="h-10 w-10 text-muted-foreground" aria-hidden />
      <h2 className="text-lg font-semibold text-surface-ink">Search is unavailable right now</h2>
      <p className="max-w-md text-sm text-muted-foreground">
        We couldn&rsquo;t search for &ldquo;{query}&rdquo;. Please try again in a moment, or browse by category.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href={buildSearchHref({ q: query })} className="inline-flex min-h-11 items-center rounded-button bg-joy-600 px-4 text-sm font-semibold text-white hover:bg-joy-700">
          Try again
        </Link>
        <Link href="/categories" className="inline-flex min-h-11 items-center rounded-button border border-mp-border px-4 text-sm font-semibold hover:bg-muted">
          Browse categories
        </Link>
      </div>
    </div>
  );
}
