import Link from 'next/link';
import { Check } from 'lucide-react';
import type { SearchCategoryFacet } from '@/lib/api-types';
import { buildSearchHref, type SearchParamsState } from '@/lib/search/search-url';
import { activePriceBucket, AGE_OPTIONS, PRICE_BUCKETS } from '@/lib/search/search-filters';
import { cn } from '@/lib/utils';

const VISIBLE_CATEGORIES = 8;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-mp-border py-4 first:pt-0 last:border-b-0">
      <h2 className="mb-2 text-mp-sm font-semibold uppercase tracking-[0.06em] text-mp-text-secondary">{title}</h2>
      <ul className="space-y-0.5">{children}</ul>
    </section>
  );
}

/** One radio-style option: a link that sets (or, when active, clears) a filter. */
function OptionLink({ href, active, label, count }: { href: string; active: boolean; label: string; count?: number }) {
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        aria-current={active ? 'true' : undefined}
        className={cn(
          'flex min-h-9 items-center gap-2.5 rounded-mp-xs px-2 text-mp-md transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary',
          active ? 'font-semibold text-mp-text-primary' : 'text-mp-text-secondary hover:bg-mp-surface-muted hover:text-mp-text-primary',
        )}
      >
        <span
          className={cn(
            'grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border',
            active ? 'border-mp-brand-primary bg-mp-brand-primary text-mp-text-primary' : 'border-mp-border-strong bg-mp-surface-base',
          )}
          aria-hidden
        >
          {active ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
        </span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {count != null && count > 0 ? <span className="shrink-0 text-mp-sm text-mp-text-tertiary">{count}</span> : null}
      </Link>
    </li>
  );
}

/**
 * Desktop filter column (Hamleys/Flipkart layout): categories the results are
 * actually in, with counts, then price, age and availability. Server-rendered
 * links — every state is a shareable URL and Back/Forward just works.
 */
export function SearchFilterSidebar({ state, categories }: { state: SearchParamsState; categories: SearchCategoryFacet[] }) {
  const price = activePriceBucket(state);
  const visible = categories.slice(0, VISIBLE_CATEGORIES);
  const more = categories.slice(VISIBLE_CATEGORIES);
  const selectedCategory = state.category ? categories.find((c) => c.slug === state.category) : null;

  return (
    <nav aria-label="Filter results" className="text-mp-md">
      {categories.length || state.category ? (
        <Section title="Category">
          {state.category && !selectedCategory ? (
            <OptionLink href={buildSearchHref(state, { category: null })} active label={state.category.replace(/-/g, ' ')} />
          ) : null}
          {visible.map((c) => (
            <OptionLink
              key={c.slug}
              href={buildSearchHref(state, { category: state.category === c.slug ? null : c.slug })}
              active={state.category === c.slug}
              label={c.name}
              count={c.count}
            />
          ))}
          {more.length ? (
            <li>
              <details className="group">
                <summary className="flex min-h-9 cursor-pointer list-none items-center px-2 text-mp-sm font-semibold text-joy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">+ {more.length} more</span>
                  <span className="hidden group-open:inline">Show fewer</span>
                </summary>
                <ul className="space-y-0.5">
                  {more.map((c) => (
                    <OptionLink
                      key={c.slug}
                      href={buildSearchHref(state, { category: state.category === c.slug ? null : c.slug })}
                      active={state.category === c.slug}
                      label={c.name}
                      count={c.count}
                    />
                  ))}
                </ul>
              </details>
            </li>
          ) : null}
        </Section>
      ) : null}

      <Section title="Price">
        {PRICE_BUCKETS.map((b) => {
          const active = price?.id === b.id;
          return (
            <OptionLink
              key={b.id}
              href={buildSearchHref(state, active ? { minPrice: null, maxPrice: null } : { minPrice: b.min || null, maxPrice: b.max || null })}
              active={active}
              label={b.label}
            />
          );
        })}
      </Section>

      <Section title="Age">
        {AGE_OPTIONS.map((a) => (
          <OptionLink
            key={a.slug}
            href={buildSearchHref(state, { age: state.age === a.slug ? null : a.slug })}
            active={state.age === a.slug}
            label={a.label}
          />
        ))}
      </Section>

      <Section title="Availability">
        <OptionLink
          href={buildSearchHref(state, { inStock: state.inStock === '1' ? null : '1' })}
          active={state.inStock === '1'}
          label="In stock only"
        />
      </Section>
    </nav>
  );
}
