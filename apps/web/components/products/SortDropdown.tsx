'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useCallback } from 'react';

import { SORT_OPTIONS } from '@/lib/product-sort';

interface SortDropdownProps {
  className?: string;
}

export function SortDropdown({ className }: SortDropdownProps = {}) {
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
      // A new order starts from its first page (the address bar may carry `?page=N`).
      params.delete('page');
      router.push(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams]
  );

  return (
    // `cn` here is a plain string-joiner (no tailwind-merge dedup) — passing
    // both the default width and a caller's width utility would leave two
    // competing `w-*` classes in the DOM with cascade order deciding the
    // winner. Let the caller's className fully replace the default instead.
    <div className={cn('relative inline-block', className ?? 'w-48')}>
      <select
        value={currentSort}
        onChange={handleSortChange}
        className="border-border text-surface-ink focus-visible:ring-spark-500 hover:bg-surface-mist font-marketplace text-mp-md h-11 lg:h-8 w-full appearance-none rounded-mp-sm border bg-transparent pl-3 pr-8 focus-visible:outline-none focus-visible:ring-2 text-center lg:text-left"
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
