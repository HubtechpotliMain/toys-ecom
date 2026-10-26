'use client';

import { Option, ProductRow, QueryRow, ViewAllRow } from '@/components/search/overlay/SuggestionRows';
import type { SearchNavItem, SearchResultGroup } from '@/lib/search/search-types';
import { cn } from '@/lib/utils';

interface SearchResultsProps {
  groups: SearchResultGroup[];
  activeId: string | null;
  onSelect: (item?: SearchNavItem) => void;
  isLoading: boolean;
  /** "Showing suggestions for …" when the typed word was corrected. */
  correctedQuery?: string | null;
  /** What the shopper typed — highlighted inside suggestions. */
  typed?: string;
  /** ↖ on a suggestion: put its text in the box without searching. */
  onFill?: (text: string) => void;
  /** `mobile`: one column, suggestions first. `desktop`: searches | products, footer. */
  layout?: 'mobile' | 'desktop';
}

function GroupHeading({ children, id }: { children: React.ReactNode; id: string }) {
  return (
    <h3 id={id} className="px-3 pb-1 pt-3 text-mp-xs font-semibold uppercase tracking-[0.08em] text-mp-text-tertiary">
      {children}
    </h3>
  );
}

function renderItem(
  item: SearchNavItem,
  activeId: string | null,
  onSelect: (item: SearchNavItem) => void,
  typed: string,
  onFill: ((text: string) => void) | undefined,
  layout: 'mobile' | 'desktop',
) {
  const active = activeId === item.id;
  let row: React.ReactNode;
  if (item.type === 'product' && item.product) {
    row = <ProductRow item={item} active={active} onSelect={onSelect} nameLines={layout === 'desktop' ? 2 : 1} />;
  } else if (item.type === 'view-all') {
    row = <ViewAllRow item={item} active={active} onSelect={onSelect} />;
  } else {
    row = (
      <QueryRow
        item={item}
        active={active}
        onSelect={onSelect}
        typed={typed}
        onFill={layout === 'mobile' ? onFill : undefined}
        showThumb={layout === 'mobile' || Boolean(item.scope)}
      />
    );
  }
  return (
    <Option key={item.id} item={item} active={active}>
      {row}
    </Option>
  );
}

function SkeletonRows({ count, thumb }: { count: number; thumb: number }) {
  return (
    <div className="space-y-1 px-3 py-2" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-1.5">
          <div className="shrink-0 animate-pulse rounded-mp-xs bg-mp-surface-muted motion-reduce:animate-none" style={{ width: thumb, height: thumb }} />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-3/4 animate-pulse rounded bg-mp-surface-muted motion-reduce:animate-none" />
            <div className="h-3 w-1/3 animate-pulse rounded bg-mp-surface-muted motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SearchResults({
  groups,
  activeId,
  onSelect,
  isLoading,
  correctedQuery,
  typed = '',
  onFill,
  layout = 'mobile',
}: SearchResultsProps) {
  const select = (item: SearchNavItem) => onSelect(item);

  // First load only: afterwards the previous suggestions stay on screen while
  // the next ones arrive, so the list never flashes empty between keystrokes.
  if (isLoading && groups.length === 0) {
    return layout === 'desktop' ? (
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2" aria-busy="true">
        <SkeletonRows count={4} thumb={20} />
        <SkeletonRows count={4} thumb={48} />
      </div>
    ) : (
      <div aria-busy="true">
        <SkeletonRows count={5} thumb={40} />
      </div>
    );
  }

  const byId = new Map(groups.map((g) => [g.id, g]));
  const notice = correctedQuery ? (
    <p className="px-3 pt-3 text-mp-sm text-mp-text-secondary">
      Showing suggestions for <span className="font-semibold text-mp-text-primary">{correctedQuery}</span>
    </p>
  ) : null;

  const section = (id: string, title?: string) => {
    const g = byId.get(id);
    if (!g?.items.length) return null;
    const headingId = `search-group-${id}`;
    return (
      <div role="group" aria-labelledby={title ? headingId : undefined} aria-label={title ? undefined : g.title}>
        {title ? <GroupHeading id={headingId}>{title}</GroupHeading> : null}
        <ul role="presentation" className="space-y-0.5">
          {g.items.map((item) => renderItem(item, activeId, select, typed, onFill, layout))}
        </ul>
      </div>
    );
  };

  if (layout === 'desktop') {
    const hasProducts = Boolean(byId.get('products')?.items.length);
    return (
      <div aria-busy={isLoading}>
        {notice}
        <div className={cn('grid gap-2', hasProducts ? 'grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : 'grid-cols-1')}>
          <div className="min-w-0">
            {section('did-you-mean', 'Did you mean')}
            {section('queries', 'Suggested searches')}
            {section('brands', 'Brands')}
          </div>
          {hasProducts ? <div className="min-w-0 border-l border-mp-border pl-2">{section('products', 'Products')}</div> : null}
        </div>
        {byId.get('view-all') ? <div className="mt-2 border-t border-mp-border pt-1">{section('view-all')}</div> : null}
      </div>
    );
  }

  return (
    <div aria-busy={isLoading}>
      {notice}
      {section('did-you-mean', 'Did you mean')}
      {section('queries')}
      {section('brands', 'Brands')}
      {section('products', 'Products')}
      {byId.get('view-all') ? <div className="mt-1 border-t border-mp-border pt-1">{section('view-all')}</div> : null}
    </div>
  );
}
