'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useCallback } from 'react';

const SORT_OPTIONS = [
  { value: 'popular', label: 'Popularity' },
  { value: 'newest', label: 'Newest First' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'discount', label: 'Discount' },
  { value: 'rating', label: 'Customer Rating' },
];

export function SortDropdown() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentSort = searchParams.get('sort') ?? 'newest';

  const handleSortChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const params = new URLSearchParams(searchParams.toString());
      if (e.target.value) {
        params.set('sort', e.target.value);
      } else {
        params.delete('sort');
      }
      router.push(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams]
  );

  return (
    <div className="relative inline-block w-48">
      <select
        value={currentSort}
        onChange={handleSortChange}
        className="border-border text-surface-ink focus-visible:ring-spark-500 hover:bg-surface-mist font-marketplace text-mp-md h-8 w-full appearance-none rounded-mp-sm border bg-transparent pl-3 pr-8 focus-visible:outline-none focus-visible:ring-2"
        aria-label="Sort products"
      >
        {SORT_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <div className="text-surface-ink pointer-events-none absolute inset-y-0 right-0 flex items-center px-2">
        <ChevronDown className="h-4 w-4" />
      </div>
    </div>
  );
}
