'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useCallback } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FilterChip } from './FilterChip';

const FILTER_GROUPS = [
  {
    id: 'category',
    label: 'Category',
    options: [
      { label: 'Action Figures', value: 'action-figures' },
      { label: 'Educational', value: 'educational' },
      { label: 'Puzzles', value: 'puzzles' },
      { label: 'Vehicles', value: 'vehicles' },
    ],
  },
  {
    id: 'age',
    label: 'Age',
    options: [
      { label: '0-2 Years', value: '0-2' },
      { label: '3-5 Years', value: '3-5' },
      { label: '6-8 Years', value: '6-8' },
      { label: '9+ Years', value: '9+' },
    ],
  },
  {
    id: 'brand',
    label: 'Brand',
    options: [
      { label: 'Lego', value: 'lego' },
      { label: 'Hot Wheels', value: 'hot-wheels' },
      { label: 'Fisher-Price', value: 'fisher-price' },
      { label: 'Nerf', value: 'nerf' },
    ],
  },
];

const PRICE_RANGES = [
  { label: 'Under ₹500', value: 'under-500' },
  { label: '₹500–₹1,000', value: '500-1000' },
  { label: '₹1,000–₹2,000', value: '1000-2000' },
  { label: '₹2,000+', value: 'over-2000' },
];

export function FilterSidebar({ className }: { className?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    category: true,
    price: true,
  });
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');

  const toggleGroup = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleFilterChange = useCallback(
    (key: string, value: string, checked: boolean) => {
      const params = new URLSearchParams(searchParams.toString());
      const currentValues = params.get(key)?.split(',') || [];

      if (checked) {
        if (!currentValues.includes(value)) {
          currentValues.push(value);
        }
      } else {
        const index = currentValues.indexOf(value);
        if (index > -1) {
          currentValues.splice(index, 1);
        }
      }

      if (currentValues.length > 0) {
        params.set(key, currentValues.join(','));
      } else {
        params.delete(key);
      }

      router.push(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams]
  );

  const applyCustomPrice = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('price_min', minPrice);
    params.set('price_max', maxPrice);
    params.delete('price_range'); // Clear predefined range
    router.push(`?${params.toString()}`, { scroll: false });
  };

  const clearAll = () => {
    const params = new URLSearchParams(searchParams.toString());
    // Keep only sort if present
    const sort = params.get('sort');
    const q = params.get('q');
    
    Array.from(params.keys()).forEach((key) => params.delete(key));
    
    if (sort) params.set('sort', sort);
    if (q) params.set('q', q);
    
    router.push(`?${params.toString()}`, { scroll: false });
  };

  // Get selected filters for chips
  const activeFilters: { key: string; value: string; label: string }[] = [];
  FILTER_GROUPS.forEach((group) => {
    const values = searchParams.get(group.id)?.split(',') || [];
    values.forEach((v) => {
      const opt = group.options.find((o) => o.value === v);
      if (opt) {
        activeFilters.push({ key: group.id, value: v, label: opt.label });
      }
    });
  });

  const priceRange = searchParams.get('price_range');
  if (priceRange) {
    const opt = PRICE_RANGES.find((o) => o.value === priceRange);
    if (opt) activeFilters.push({ key: 'price_range', value: priceRange, label: opt.label });
  }

  const pMin = searchParams.get('price_min');
  const pMax = searchParams.get('price_max');
  if (pMin || pMax) {
    activeFilters.push({
      key: 'custom_price',
      value: 'custom',
      label: `₹${pMin || '0'} - ₹${pMax || 'Any'}`,
    });
  }

  return (
    <div className={cn("w-60 shrink-0 sticky top-[var(--kj-mp-header-total,80px)] self-start hidden lg:block overflow-y-auto max-h-[calc(100vh-var(--kj-mp-header-total,80px))]", className)}>
      <div className="flex items-center justify-between py-4">
        <h2 className="font-marketplace text-mp-lg font-bold">Filters</h2>
        {activeFilters.length > 0 && (
          <button
            onClick={clearAll}
            className="text-mp-sm text-spark-600 hover:underline"
          >
            Clear All
          </button>
        )}
      </div>

      {activeFilters.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4 pb-4 border-b border-border">
          {activeFilters.map((f) => (
            <FilterChip
              key={`${f.key}-${f.value}`}
              label={f.label}
              onRemove={() => {
                if (f.key === 'custom_price') {
                  const params = new URLSearchParams(searchParams.toString());
                  params.delete('price_min');
                  params.delete('price_max');
                  router.push(`?${params.toString()}`, { scroll: false });
                } else {
                  handleFilterChange(f.key, f.value, false);
                }
              }}
            />
          ))}
        </div>
      )}

      <div className="space-y-1">
        {FILTER_GROUPS.map((group) => (
          <div key={group.id} className="border-b border-border py-mp-6">
            <button
              onClick={() => toggleGroup(group.id)}
              className="flex w-full items-center justify-between font-marketplace text-mp-md font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 rounded"
              aria-expanded={expanded[group.id]}
            >
              {group.label}
              {expanded[group.id] ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
            {expanded[group.id] && (
              <div className="mt-3 space-y-2">
                {group.options.map((opt) => {
                  const isChecked = (searchParams.get(group.id)?.split(',') || []).includes(opt.value);
                  return (
                    <label
                      key={opt.value}
                      className="flex cursor-pointer items-center gap-2 rounded px-mp-7 hover:bg-surface-mist py-1"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => handleFilterChange(group.id, opt.value, e.target.checked)}
                        className="text-spark-600 focus-visible:ring-spark-500 rounded border-border"
                      />
                      <span className="font-marketplace text-mp-md">{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        ))}

        <div className="border-b border-border py-mp-6">
          <button
            onClick={() => toggleGroup('price')}
            className="flex w-full items-center justify-between font-marketplace text-mp-md font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 rounded"
            aria-expanded={expanded['price']}
          >
            Price
            {expanded['price'] ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {expanded['price'] && (
            <div className="mt-3 space-y-2">
              {PRICE_RANGES.map((opt) => {
                const isChecked = searchParams.get('price_range') === opt.value;
                return (
                  <label
                    key={opt.value}
                    className="flex cursor-pointer items-center gap-2 rounded px-mp-7 hover:bg-surface-mist py-1"
                  >
                    <input
                      type="radio"
                      name="price_range"
                      checked={isChecked}
                      onChange={() => {
                        const params = new URLSearchParams(searchParams.toString());
                        params.set('price_range', opt.value);
                        params.delete('price_min');
                        params.delete('price_max');
                        router.push(`?${params.toString()}`, { scroll: false });
                      }}
                      className="text-spark-600 focus-visible:ring-spark-500 border-border"
                    />
                    <span className="font-marketplace text-mp-md">{opt.label}</span>
                  </label>
                );
              })}
              
              <div className="mt-4 px-mp-7">
                <span className="text-mp-sm font-medium mb-2 block">Custom Range</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    placeholder="Min"
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    className="w-full rounded border border-border px-2 py-1 text-mp-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
                    aria-label="Minimum price"
                  />
                  <span>-</span>
                  <input
                    type="number"
                    placeholder="Max"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    className="w-full rounded border border-border px-2 py-1 text-mp-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
                    aria-label="Maximum price"
                  />
                  <button
                    onClick={applyCustomPrice}
                    className="rounded bg-surface-ink px-3 py-1 text-mp-sm text-surface-snow hover:bg-surface-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
                  >
                    Go
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
