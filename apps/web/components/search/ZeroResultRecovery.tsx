import Link from 'next/link';
import { Gift, Sparkles } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { RecoveryClickTracker } from '@/components/search/RecoveryClickTracker';
import { discoveryApi } from '@/lib/api';
import type { SearchResult } from '@/lib/api-types';
import { AGE_BANDS } from '@/lib/navigation';
import { buildSearchHref, type SearchParamsState } from '@/lib/search/search-url';

const chip =
  'inline-flex min-h-11 items-center gap-1.5 rounded-full border border-mp-border px-4 text-mp-md hover:bg-mp-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary';
const heading = 'mb-3 text-mp-lg font-semibold';

/** The two guided ways to a gift, for a shopper who does not know the word for what they want. */
const GUIDES = [
  {
    kind: 'gift_finder',
    href: '/explore/gift-finder',
    icon: Gift,
    title: 'Gift Finder',
    text: 'Tell us the age and budget. We suggest toys.',
  },
  {
    kind: 'assistant',
    href: '/explore/assistant',
    icon: Sparkles,
    title: 'Ask the toy assistant',
    text: 'Describe the child or the occasion in your own words.',
  },
] as const;

/**
 * A search that found nothing must still lead somewhere a shopper can buy.
 * Every block is a real place in the shop with real numbers: categories with
 * the count the search engine reports, age and budget pages, the gift finder,
 * and what other people search for. Nothing here is a product we pretend
 * matched.
 */
export async function ZeroResultRecovery({
  query,
  state,
  results,
  hasFilters,
}: {
  query: string;
  state: SearchParamsState;
  results: Pick<SearchResult, 'trending' | 'browseCategories' | 'searchId'>;
  hasFilters: boolean;
}) {
  if (hasFilters) {
    return (
      <EmptyState
        title="No products match these filters"
        description="Try removing a filter to see more products."
        actionLabel="Clear filters"
        actionHref={buildSearchHref({ q: state.q, sort: state.sort })}
      />
    );
  }

  const nav = (await discoveryApi.getNav().catch(() => null))?.data;
  const interests = nav?.interest?.slice(0, 6) ?? [];
  const budgets = nav?.budget?.slice(0, 4) ?? [];
  const categories = results.browseCategories ?? [];
  const trending = results.trending ?? [];

  return (
    <RecoveryClickTracker searchId={results.searchId}>
      <div className="space-y-8">
        <EmptyState
          title={`No results for “${query}”`}
          description="Kuch nahi mila. Check the spelling, try a shorter word, or start from one of these."
          actionLabel="Browse all categories"
          actionHref="/categories"
        />

        {categories.length > 0 ? (
          <section aria-labelledby="zr-categories">
            <h2 id="zr-categories" className={heading}>
              Browse a category
            </h2>
            <ul className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <li key={c.slug}>
                  <Link href={c.href} data-recovery="category" className={chip}>
                    {c.name}
                    <span className="text-mp-sm text-mp-text-secondary">
                      {c.count.toLocaleString('en-IN')}
                      <span className="sr-only"> toys</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="zr-age">
          <h2 id="zr-age" className={heading}>
            Shop by age
          </h2>
          <ul className="flex flex-wrap gap-2">
            {AGE_BANDS.map((age) => (
              <li key={age.href}>
                <Link href={age.href} data-recovery="shop_by_age" className={chip}>
                  <span aria-hidden>{age.emoji}</span> {age.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {budgets.length > 0 ? (
          <section aria-labelledby="zr-budget">
            <h2 id="zr-budget" className={heading}>
              Shop by budget
            </h2>
            <ul className="flex flex-wrap gap-2">
              {budgets.map((b) => (
                <li key={b.id}>
                  <Link href={`/explore/budget/${b.slug}`} data-recovery="shop_by_budget" className={chip}>
                    {b.emoji ? <span aria-hidden>{b.emoji}</span> : null} {b.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="zr-guides">
          <h2 id="zr-guides" className={heading}>
            Not sure what to get?
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {GUIDES.map((g) => (
              <li key={g.kind}>
                <Link
                  href={g.href}
                  data-recovery={g.kind}
                  className="flex min-h-11 items-start gap-3 rounded-friendly border border-mp-border p-4 hover:bg-mp-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary"
                >
                  <g.icon className="mt-0.5 h-5 w-5 shrink-0 text-joy-700" aria-hidden />
                  <span>
                    <span className="block text-mp-md font-semibold text-mp-text-primary">{g.title}</span>
                    <span className="block text-mp-sm text-mp-text-secondary">{g.text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {interests.length > 0 ? (
          <section aria-labelledby="zr-interests">
            <h2 id="zr-interests" className={heading}>
              Popular interests
            </h2>
            <ul className="flex flex-wrap gap-2">
              {interests.map((item) => (
                <li key={item.id}>
                  <Link href={`/explore/interest/${item.slug}`} data-recovery="category" className={chip}>
                    {item.emoji ? <span aria-hidden>{item.emoji}</span> : null} {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {trending.length > 0 ? (
          <section aria-labelledby="zr-trending">
            <h2 id="zr-trending" className={heading}>
              Popular searches
            </h2>
            <ul className="flex flex-wrap gap-2">
              {trending.map((t) => (
                <li key={t}>
                  <Link href={buildSearchHref({}, { q: t })} data-recovery="trending" className={chip}>
                    {t}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </RecoveryClickTracker>
  );
}
