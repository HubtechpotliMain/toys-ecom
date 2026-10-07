'use client';

import { ArrowDownUp, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Status filters are exactly the values the orders API already accepts — the
 * same five the previous `<Select>` offered. Nothing was added: the backend
 * also emits `packed`, `ready_to_ship`, `out_for_delivery`, `refunded` and
 * the two `partially_*` states, but those were not filterable before and
 * inventing a filter for them would mean changing the API, which this
 * redesign does not do. They still render correctly in the rows themselves.
 */
export const ORDER_FILTERS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
] as const;

interface OrdersToolbarProps {
  search: string;
  status: string;
  sort: 'newest' | 'oldest';
  onSearchChange: (v: string) => void;
  onStatusChange: (v: string) => void;
  onSortChange: (v: 'newest' | 'oldest') => void;
}

export function OrdersToolbar({
  search,
  status,
  sort,
  onSearchChange,
  onStatusChange,
  onSortChange,
}: OrdersToolbarProps) {
  return (
    <div className="mb-5 space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            id="order-search"
            type="search"
            inputMode="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by order number"
            aria-label="Search orders by order number"
            className="h-11 w-full rounded-lg border border-border/70 bg-card pl-9 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>

        {/* Two values, so a toggle rather than a select — one tap instead of
            open-pick-close, and it states the current order in words. */}
        <button
          type="button"
          onClick={() => onSortChange(sort === 'newest' ? 'oldest' : 'newest')}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border/70 bg-card px-3 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
        >
          <ArrowDownUp className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">{sort === 'newest' ? 'Newest' : 'Oldest'}</span>
          <span className="sr-only sm:hidden">
            Sorted {sort === 'newest' ? 'newest first' : 'oldest first'}. Change order.
          </span>
        </button>
      </div>

      {/*
        Bleeds into the page gutter so the first chip aligns with the page
        text and the last one can scroll past the edge instead of being
        clipped by it. `-mx-4 px-4` cancels out exactly against the layout's
        own `px-4`, so this adds no document width at any viewport.
      */}
      <div
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="Filter orders by status"
      >
        {ORDER_FILTERS.map((f) => {
          const active = status === f.value;
          return (
            <button
              key={f.value || 'all'}
              type="button"
              onClick={() => onStatusChange(f.value)}
              aria-pressed={active}
              className={cn(
                'h-9 shrink-0 rounded-full border px-3.5 text-[0.8125rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500',
                active
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border/70 bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              {f.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
