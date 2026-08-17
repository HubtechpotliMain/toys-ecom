'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Filter } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { FilterDrawer } from '@/components/products/FilterDrawer';

interface FacetItem {
  slug: string;
  name: string;
}

interface SearchFilterBarProps {
  brands: FacetItem[];
}

/**
 * Search's filter trigger — same FilterDrawer/FilterSidebar category and
 * /products use (brand + price + availability only; search's Meilisearch
 * index doesn't have a working age-dimension or discount-range filter yet,
 * see FilterSidebar's showAgeAndDiscount prop).
 */
export function SearchFilterBar({ brands }: SearchFilterBarProps) {
  const [open, setOpen] = useState(false);
  const searchParams = useSearchParams();

  const activeCount = useMemo(() => {
    let n = 0;
    if (searchParams.get('brand')) n += 1;
    if (searchParams.get('minPrice') || searchParams.get('maxPrice')) n += 1;
    if (searchParams.get('inStock')) n += 1;
    return n;
  }, [searchParams]);

  return (
    <>
      <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => setOpen(true)}>
        <Filter className="mr-1.5 h-4 w-4" aria-hidden />
        Filter
        {activeCount > 0 ? (
          <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-spark-500 px-1 text-[10px] font-bold text-surface-ink">
            {activeCount}
          </span>
        ) : null}
      </Button>
      <FilterDrawer open={open} onClose={() => setOpen(false)} brands={brands} showAgeAndDiscount={false} />
    </>
  );
}
