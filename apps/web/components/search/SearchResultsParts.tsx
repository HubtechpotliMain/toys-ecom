import Link from 'next/link';
import { ChevronLeft, ChevronRight, Info, SearchX, X } from 'lucide-react';
import type { SearchResult } from '@/lib/api-types';
import { buildSearchHref, type SearchParamsState } from '@/lib/search/search-url';
import { CorrectionLink } from '@/components/search/SearchResultsClickTracker';
import { ageLabel, priceLabel } from '@/lib/search/search-filters';
import { cn } from '@/lib/utils';

const chip =
  'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary';

/**
 * What the engine did with the query, said plainly: a correction it applied
 * (with the way back to what was typed), one it only suggests, a partial
 * match, a brand the store does not carry, or a degraded engine.
 */
export function SearchNotices({ results, state }: { results: SearchResult; state: SearchParamsState }) {
  const notes: React.ReactNode[] = [];
  const c = results.correction;
  const u = results.understood;
  // A query typed in Hindi script was read into catalogue words: say what we
  // understood, next to what was typed, so a wrong reading is obvious.
  if (u && c?.mode !== 'auto') {
    notes.push(
      <p key="understood" className="break-words">
        Showing results for <strong className="text-surface-ink">{u.as}</strong>{' '}
        <span className="text-muted-foreground">
          (<span lang="hi">{u.from}</span>)
        </span>
      </p>,
    );
  }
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
  // An age or a budget read out of the words ("doll under 500") is a guess at
  // what was meant: say what was read, and give one tap to search the product
  // word without it.
  const read = results.intent?.labels ?? [];
  const plain = results.effectiveQuery?.trim();
  if (read.length && plain && !results.relaxed && plain.toLowerCase() !== results.query.trim().toLowerCase()) {
    notes.push(
      <p key="intent" className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground">We read this as:</span>
        {read.map((label) => (
          <span key={label} className={cn(chip, 'border-mp-border bg-mp-surface-muted font-medium text-mp-text-primary')}>
            {label}
          </span>
        ))}
        <Link
          href={buildSearchHref({}, { q: plain })}
          className="inline-flex min-h-9 items-center gap-1 font-semibold text-joy-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 rounded-sm"
        >
          Search “{plain}” without these
          <X className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </p>,
    );
  }
  if (results.relaxed) {
    const fit = results.intent?.labels?.length ? results.intent.labels.join(', ') : null;
    notes.push(
      results.relaxedBy === 'filters' ? (
        // None of the words matched: be plain that these are chosen by age or budget only.
        <p key="relaxed" className="break-words text-muted-foreground">
          We couldn&rsquo;t find &ldquo;{results.query}&rdquo;. Showing toys that fit{fit ? `: ${fit}` : ' your filters'}.
        </p>
      ) : (
        <p key="relaxed" className="break-words text-muted-foreground">
          No exact matches for &ldquo;{results.query}&rdquo; — these match some of your words.
        </p>
      ),
    );
  }
  if (results.related?.length) {
    notes.push(
      <p key="related" className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground">We don&rsquo;t stock &ldquo;{results.query}&rdquo;. You might like:</span>
        {results.related.map((r) => (
          <Link key={r} href={buildSearchHref({}, { q: r })} data-recovery="related" className={cn(chip, 'border-joy-200 bg-joy-50 text-joy-800 hover:bg-joy-100')}>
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

/**
 * Applied filters as removable chips, plus "Clear all". Rendered only when
 * something is applied — never a row of every possible filter.
 */
export function ActiveFilterChips({ state, categoryName }: { state: SearchParamsState; categoryName?: string | null }) {
  const chips: Array<{ key: string; label: string; href: string }> = [];
  if (state.category) chips.push({ key: 'category', label: categoryName ?? state.category.replace(/-/g, ' '), href: buildSearchHref(state, { category: null }) });
  const price = priceLabel(state);
  if (price) chips.push({ key: 'price', label: price, href: buildSearchHref(state, { minPrice: null, maxPrice: null }) });
  const age = ageLabel(state.age);
  if (state.age) chips.push({ key: 'age', label: age ?? state.age, href: buildSearchHref(state, { age: null }) });
  if (state.inStock === '1') chips.push({ key: 'stock', label: 'In stock', href: buildSearchHref(state, { inStock: null }) });
  if (state.brand) chips.push({ key: 'brand', label: state.brand.replace(/-/g, ' '), href: buildSearchHref(state, { brand: null }) });
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Applied filters" role="group">
      {chips.map((c) => (
        <Link
          key={c.key}
          href={c.href}
          scroll={false}
          aria-label={`Remove filter: ${c.label}`}
          className={cn(chip, 'border-mp-border bg-mp-surface-muted font-medium capitalize text-mp-text-primary hover:border-mp-border-strong')}
        >
          {c.label}
          <X className="h-3.5 w-3.5" aria-hidden />
        </Link>
      ))}
      {chips.length > 1 ? (
        <Link
          href={buildSearchHref({ q: state.q, sort: state.sort })}
          scroll={false}
          className="px-1 text-mp-sm font-semibold text-joy-700 hover:underline"
        >
          Clear all
        </Link>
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
          <span key={p} aria-current="page" className={cn(cls, 'border-joy-700 bg-joy-700 text-white')}>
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
        <Link href={buildSearchHref({ q: query })} className="inline-flex min-h-11 items-center rounded-button bg-joy-700 px-4 text-sm font-semibold text-white hover:bg-joy-800">
          Try again
        </Link>
        <Link href="/categories" className="inline-flex min-h-11 items-center rounded-button border border-mp-border px-4 text-sm font-semibold hover:bg-muted">
          Browse categories
        </Link>
      </div>
    </div>
  );
}
