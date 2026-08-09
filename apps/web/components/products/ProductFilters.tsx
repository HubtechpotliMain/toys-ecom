'use client';

import { useState } from 'react';
import { FilterDrawer } from './FilterDrawer';
import { SortDropdown } from './SortDropdown';
import { Filter, ArrowUpDown } from 'lucide-react';
import { Button } from '@repo/ui/button';

export function ProductFilters() {
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  return (
    <>
      {/* Desktop Toolbar */}
      <div className="hidden lg:flex items-center justify-between py-4 border-b border-border">
        <div className="text-mp-md text-surface-ink-muted">
          <span className="font-semibold text-surface-ink">Showing results</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-mp-md text-surface-ink-muted">Sort by:</span>
          <SortDropdown />
        </div>
      </div>

      {/* Mobile Toolbar */}
      <div className="flex lg:hidden items-center border-y border-border bg-surface-snow py-2">
        <button
          onClick={() => setIsFilterOpen(true)}
          className="flex flex-1 items-center justify-center gap-2 border-r border-border py-2 text-mp-md font-semibold text-surface-ink hover:bg-surface-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
        >
          <Filter className="h-4 w-4" />
          FILTER
        </button>
        <div className="flex flex-1 items-center justify-center relative">
          <ArrowUpDown className="h-4 w-4 absolute left-8 pointer-events-none text-surface-ink" />
          <select 
            className="w-full appearance-none bg-transparent py-2 pl-14 pr-4 text-mp-md font-semibold text-surface-ink text-center hover:bg-surface-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
            onChange={(e) => {
              const params = new URLSearchParams(window.location.search);
              if (e.target.value) {
                params.set('sort', e.target.value);
              } else {
                params.delete('sort');
              }
              window.location.search = params.toString();
            }}
            aria-label="Sort products"
          >
            <option value="" disabled hidden>SORT</option>
            <option value="popular">Popularity</option>
            <option value="newest">Newest First</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="discount">Discount</option>
            <option value="rating">Customer Rating</option>
          </select>
        </div>
      </div>

      <FilterDrawer open={isFilterOpen} onClose={() => setIsFilterOpen(false)} />
    </>
  );
}
