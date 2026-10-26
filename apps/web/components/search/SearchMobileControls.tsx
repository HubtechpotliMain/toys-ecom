'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownUp, Check, SlidersHorizontal, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@repo/ui/dialog';
import type { SearchCategoryFacet } from '@/lib/api-types';
import { buildSearchHref, type SearchParamsState } from '@/lib/search/search-url';
import {
  activeFilterCount,
  activePriceBucket,
  AGE_OPTIONS,
  PRICE_BUCKETS,
  SEARCH_SORTS,
  SORT_VALUES,
  sortLabel,
} from '@/lib/search/search-filters';
import { cn } from '@/lib/utils';

interface Props {
  state: SearchParamsState;
  categories: SearchCategoryFacet[];
}

/** Bottom sheet: focus-trapped, scroll-locked, closes on Escape/backdrop, respects the home indicator. */
function Sheet({
  open,
  onOpenChange,
  title,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className={cn(
          'bottom-0 left-0 top-auto flex max-h-[85dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden p-0',
          'rounded-b-none rounded-t-2xl border-0 bg-mp-surface-base shadow-lg',
          'data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom !zoom-in-100 !zoom-out-100 motion-reduce:!animate-none',
          '[&>button.absolute]:hidden',
        )}
      >
        <div className="flex items-center justify-between border-b border-mp-border px-4 py-3">
          <DialogTitle className="text-mp-lg font-semibold text-mp-text-primary">{title}</DialogTitle>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label={`Close ${title.toLowerCase()}`}
            className="grid h-10 w-10 place-items-center rounded-full text-mp-text-secondary hover:bg-mp-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer ? (
          <div className="border-t border-mp-border px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">{footer}</div>
        ) : (
          <div className="pb-[env(safe-area-inset-bottom)]" />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RadioRow({
  checked,
  label,
  count,
  onSelect,
}: {
  checked: boolean;
  label: string;
  count?: number;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn(
        'flex min-h-12 w-full items-center gap-3 px-4 text-left text-mp-lg',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mp-brand-primary',
        checked ? 'font-semibold text-mp-text-primary' : 'text-mp-text-secondary',
      )}
    >
      <span
        className={cn(
          'grid h-5 w-5 shrink-0 place-items-center rounded-full border-2',
          checked ? 'border-joy-700' : 'border-mp-border-strong',
        )}
        aria-hidden
      >
        {checked ? <span className="h-2.5 w-2.5 rounded-full bg-joy-700" /> : null}
      </span>
      <span className="min-w-0 flex-1">{label}</span>
      {count != null && count > 0 ? <span className="text-mp-sm text-mp-text-tertiary">{count}</span> : null}
    </button>
  );
}

type Draft = Pick<SearchParamsState, 'category' | 'minPrice' | 'maxPrice' | 'age' | 'inStock'>;
type Pane = 'category' | 'price' | 'age' | 'availability';

/**
 * Phone results toolbar: two equal buttons (Flipkart pattern) that open
 * bottom sheets, instead of three rows of chips competing with the grid.
 * Sort applies on tap. Filters are drafted and applied together.
 */
export function SearchMobileControls({ state, categories }: Props) {
  const router = useRouter();
  const [sortOpen, setSortOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [pane, setPane] = useState<Pane>(categories.length ? 'category' : 'price');
  const [draft, setDraft] = useState<Draft>({});
  const filters = activeFilterCount(state);
  const currentSort = state.sort && SORT_VALUES.has(state.sort) ? state.sort : 'relevance';

  const openFilters = () => {
    setDraft({
      category: state.category,
      minPrice: state.minPrice,
      maxPrice: state.maxPrice,
      age: state.age,
      inStock: state.inStock,
    });
    setFilterOpen(true);
  };

  const draftPrice = activePriceBucket(draft as SearchParamsState);
  const draftCount = useMemo(() => activeFilterCount(draft as SearchParamsState), [draft]);

  const apply = () => {
    setFilterOpen(false);
    router.push(
      buildSearchHref(state, {
        category: draft.category ?? null,
        minPrice: draft.minPrice ?? null,
        maxPrice: draft.maxPrice ?? null,
        age: draft.age ?? null,
        inStock: draft.inStock ?? null,
        brand: null,
      }),
      { scroll: true },
    );
  };

  const panes: Array<{ id: Pane; label: string; set: boolean }> = [
    ...(categories.length || draft.category ? [{ id: 'category' as const, label: 'Category', set: Boolean(draft.category) }] : []),
    { id: 'price', label: 'Price', set: Boolean(draft.minPrice || draft.maxPrice) },
    { id: 'age', label: 'Age', set: Boolean(draft.age) },
    { id: 'availability', label: 'Availability', set: Boolean(draft.inStock) },
  ];

  const toolbarButton =
    'flex min-h-12 flex-1 items-center justify-center gap-2 text-mp-md font-semibold text-mp-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mp-brand-primary active:bg-mp-surface-muted';

  return (
    <>
      <div className="-mx-4 flex divide-x divide-mp-border border-y border-mp-border bg-mp-surface-base lg:hidden">
        <button type="button" className={toolbarButton} onClick={() => setSortOpen(true)} aria-haspopup="dialog">
          <ArrowDownUp className="h-4 w-4" aria-hidden />
          <span className="min-w-0 truncate">
            Sort{currentSort !== 'relevance' ? <span className="font-normal text-mp-text-secondary">: {sortLabel(currentSort)}</span> : null}
          </span>
        </button>
        <button type="button" className={toolbarButton} onClick={openFilters} aria-haspopup="dialog">
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          Filter
          {filters ? (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-mp-brand-primary px-1.5 text-mp-xs font-bold text-mp-text-primary">
              {filters}
            </span>
          ) : null}
        </button>
      </div>

      <Sheet open={sortOpen} onOpenChange={setSortOpen} title="Sort by">
        <div role="radiogroup" aria-label="Sort by" className="py-1">
          {SEARCH_SORTS.map((s) => (
            <RadioRow
              key={s.value}
              checked={currentSort === s.value}
              label={s.label}
              onSelect={() => {
                setSortOpen(false);
                if (s.value !== currentSort) router.push(buildSearchHref(state, { sort: s.value }));
              }}
            />
          ))}
        </div>
      </Sheet>

      <Sheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        title="Filters"
        footer={
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setDraft({})}
              disabled={draftCount === 0}
              className="min-h-12 flex-1 rounded-mp-sm border border-mp-border text-mp-md font-semibold text-mp-text-primary disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary"
            >
              Clear all
            </button>
            <button
              type="button"
              onClick={apply}
              className="min-h-12 flex-[2] rounded-mp-sm bg-mp-brand-primary text-mp-md font-bold text-mp-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary focus-visible:ring-offset-2"
            >
              Apply{draftCount ? ` (${draftCount})` : ''}
            </button>
          </div>
        }
      >
        <div className="grid min-h-[min(60dvh,420px)] grid-cols-[minmax(0,38%)_minmax(0,1fr)]">
          <div role="tablist" aria-orientation="vertical" aria-label="Filter type" className="border-r border-mp-border bg-mp-surface-muted">
            {panes.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                id={`filter-tab-${p.id}`}
                aria-selected={pane === p.id}
                aria-controls={`filter-pane-${p.id}`}
                onClick={() => setPane(p.id)}
                className={cn(
                  'flex min-h-12 w-full items-center justify-between gap-2 border-l-4 px-3 text-left text-mp-md',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mp-brand-primary',
                  pane === p.id
                    ? 'border-mp-brand-primary bg-mp-surface-base font-semibold text-mp-text-primary'
                    : 'border-transparent text-mp-text-secondary',
                )}
              >
                {p.label}
                {p.set ? <span className="h-2 w-2 rounded-full bg-joy-700" aria-label="(selected)" /> : null}
              </button>
            ))}
          </div>

          <div role="tabpanel" id={`filter-pane-${pane}`} aria-labelledby={`filter-tab-${pane}`} className="py-1">
            {pane === 'category' ? (
              <div role="radiogroup" aria-label="Category">
                {categories.map((c) => (
                  <RadioRow
                    key={c.slug}
                    checked={draft.category === c.slug}
                    label={c.name}
                    count={c.count}
                    onSelect={() => setDraft((d) => ({ ...d, category: d.category === c.slug ? undefined : c.slug }))}
                  />
                ))}
              </div>
            ) : null}
            {pane === 'price' ? (
              <div role="radiogroup" aria-label="Price">
                {PRICE_BUCKETS.map((b) => (
                  <RadioRow
                    key={b.id}
                    checked={draftPrice?.id === b.id}
                    label={b.label}
                    onSelect={() =>
                      setDraft((d) =>
                        draftPrice?.id === b.id
                          ? { ...d, minPrice: undefined, maxPrice: undefined }
                          : { ...d, minPrice: b.min || undefined, maxPrice: b.max || undefined },
                      )
                    }
                  />
                ))}
              </div>
            ) : null}
            {pane === 'age' ? (
              <div role="radiogroup" aria-label="Age">
                {AGE_OPTIONS.map((a) => (
                  <RadioRow
                    key={a.slug}
                    checked={draft.age === a.slug}
                    label={a.label}
                    onSelect={() => setDraft((d) => ({ ...d, age: d.age === a.slug ? undefined : a.slug }))}
                  />
                ))}
              </div>
            ) : null}
            {pane === 'availability' ? (
              <button
                type="button"
                role="checkbox"
                aria-checked={draft.inStock === '1'}
                onClick={() => setDraft((d) => ({ ...d, inStock: d.inStock === '1' ? undefined : '1' }))}
                className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-mp-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mp-brand-primary"
              >
                <span
                  className={cn(
                    'grid h-5 w-5 shrink-0 place-items-center rounded-[5px] border-2',
                    draft.inStock === '1' ? 'border-mp-brand-primary bg-mp-brand-primary text-mp-text-primary' : 'border-mp-border-strong',
                  )}
                  aria-hidden
                >
                  {draft.inStock === '1' ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                </span>
                In stock only
              </button>
            ) : null}
          </div>
        </div>
      </Sheet>
    </>
  );
}
