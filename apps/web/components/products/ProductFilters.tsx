'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { FilterDrawer } from './FilterDrawer';
import { SortDropdown } from './SortDropdown';
import { ProductViewToggle } from './ProductViewToggle';
import { Filter, SlidersHorizontal } from 'lucide-react';

interface FacetItem {
  slug: string;
  name: string;
}

interface ProductFiltersProps {
  brands?: FacetItem[];
  ages?: FacetItem[];
}

export function ProductFilters({ brands, ages }: ProductFiltersProps) {
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const searchParams = useSearchParams();

  // Mirrors FilterSidebar's own count exactly — same URL params, same logic.
  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (searchParams.get('brand')) n += 1;
    if (searchParams.get('age')) n += 1;
    if (searchParams.get('minPrice') || searchParams.get('maxPrice')) n += 1;
    if (searchParams.get('discount')) n += 1;
    if (searchParams.get('inStock')) n += 1;
    return n;
  }, [searchParams]);

  return (
    <>
      {/* Desktop Toolbar — same sticky pill-sort language as the category
          PLP toolbar (PlpToolbar), so /products doesn't feel like a
          different shopping experience from /categories/[slug]. */}
      <div className="sticky top-16 z-30 hidden items-center justify-between border-b border-black/[0.04] bg-[rgba(250,248,244,0.92)] py-2 backdrop-blur-md lg:flex">
        <div className="text-mp-md text-surface-ink-muted">
          <span className="font-semibold text-surface-ink">Showing results</span>
        </div>
        <div className="flex items-center gap-2.5">
          <label className="relative inline-flex h-10 items-center rounded-full border border-black/10 bg-white pl-3.5 pr-1 shadow-sm">
            <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5 flex-shrink-0 text-surface-ink-muted" aria-hidden />
            <SortDropdown />
          </label>
          <ProductViewToggle />
        </div>
      </div>

      {/* Mobile Toolbar — same SortDropdown as desktop, was a hand-rolled
          duplicate <select> with its own option list before this pass. */}
      <div className="flex lg:hidden items-center gap-2 border-y border-border bg-surface-snow py-2 px-1">
        <button
          onClick={() => setIsFilterOpen(true)}
          className="flex flex-1 items-center justify-center gap-2 h-11 rounded-mp-sm text-mp-md font-semibold text-surface-ink hover:bg-surface-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
        >
          <Filter className="h-4 w-4" />
          Filter
          {activeFilterCount > 0 ? (
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-spark-500 px-1 text-[10px] font-bold text-surface-ink">
              {activeFilterCount}
            </span>
          ) : null}
        </button>
        <div className="flex-1">
          <SortDropdown className="w-full" />
        </div>
      </div>

      <FilterDrawer open={isFilterOpen} onClose={() => setIsFilterOpen(false)} brands={brands} ages={ages} />
    </>
  );
}
