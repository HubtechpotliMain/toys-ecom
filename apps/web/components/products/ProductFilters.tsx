'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { Button } from '@repo/ui/button';

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'popular', label: 'Popular' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
] as const;

export function ProductFilters() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentSort = searchParams.get('sort') ?? 'newest';

  const updateSort = useCallback(
    (sort: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('sort', sort);
      router.push(`?${params.toString()}`);
    },
    [router, searchParams],
  );

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-friendly border border-border/60 bg-surface-snow p-4 shadow-soft">
      <span className="text-body-sm font-medium text-muted-foreground">Sort by</span>
      <div className="flex flex-wrap gap-2">
      {SORT_OPTIONS.map((option) => (
        <Button
          key={option.value}
          variant={currentSort === option.value ? 'default' : 'outline'}
          size="sm"
          onClick={() => updateSort(option.value)}
          aria-pressed={currentSort === option.value}
        >
          {option.label}
        </Button>
      ))}
      </div>
    </div>
  );
}
