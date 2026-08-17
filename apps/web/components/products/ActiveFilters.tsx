'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { X } from 'lucide-react';
import { PRICE_RANGES, DISCOUNT_RANGES } from './FilterSidebar';

interface FacetItem {
  slug: string;
  name: string;
}

interface ActiveFiltersProps {
  brands?: FacetItem[];
  ages?: FacetItem[];
}

interface Chip {
  key: string;
  label: string;
  /** Removes just this filter, keeping every other active filter + sort/search intact. */
  remove: (params: URLSearchParams) => void;
}

/**
 * Removable filter chips shown above the product grid — reads the exact same
 * URL params FilterSidebar writes, so it works unmodified on /products,
 * /categories/[slug], and /search without any filter-state duplication.
 */
export function ActiveFilters({ brands = [], ages = [] }: ActiveFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const chips: Chip[] = [];

  const brandSlug = searchParams.get('brand');
  if (brandSlug) {
    const name = brands.find((b) => b.slug === brandSlug)?.name ?? brandSlug;
    chips.push({ key: 'brand', label: name, remove: (p) => p.delete('brand') });
  }

  const ageSlug = searchParams.get('age');
  if (ageSlug) {
    const name = ages.find((a) => a.slug === ageSlug)?.name ?? ageSlug;
    chips.push({ key: 'age', label: name, remove: (p) => p.delete('age') });
  }

  const minPrice = searchParams.get('minPrice');
  const maxPrice = searchParams.get('maxPrice');
  if (minPrice || maxPrice) {
    const preset = PRICE_RANGES.find((r) => r.min === (minPrice ?? '') && r.max === (maxPrice ?? ''));
    const label = preset?.label ?? (maxPrice ? `Under ₹${maxPrice}` : `Above ₹${minPrice}`);
    chips.push({
      key: 'price',
      label,
      remove: (p) => {
        p.delete('minPrice');
        p.delete('maxPrice');
      },
    });
  }

  const discountValue = searchParams.get('discount');
  if (discountValue) {
    const label = DISCOUNT_RANGES.find((d) => d.value === discountValue)?.label ?? `${discountValue}% off`;
    chips.push({ key: 'discount', label, remove: (p) => p.delete('discount') });
  }

  if (searchParams.get('inStock')) {
    chips.push({ key: 'inStock', label: 'In stock', remove: (p) => p.delete('inStock') });
  }

  if (!chips.length) return null;

  const removeChip = (chip: Chip) => {
    const params = new URLSearchParams(searchParams.toString());
    chip.remove(params);
    params.delete('page');
    const qs = params.toString();
    router.push(qs ? `?${qs}` : '?', { scroll: false });
  };

  const clearAll = () => {
    const params = new URLSearchParams(searchParams.toString());
    const sort = params.get('sort');
    const q = params.get('q');
    Array.from(params.keys()).forEach((k) => params.delete(k));
    if (sort) params.set('sort', sort);
    if (q) params.set('q', q);
    const qs = params.toString();
    router.push(qs ? `?${qs}` : '?', { scroll: false });
  };

  return (
    <div className="mb-3 flex items-center gap-2 overflow-x-auto pb-1" aria-label="Active filters">
      <div className="flex flex-none items-center gap-1.5">
        {chips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => removeChip(chip)}
            className="inline-flex h-8 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-black/10 bg-white px-3 text-xs font-medium text-surface-ink shadow-sm transition-colors hover:border-black/20"
          >
            {chip.label}
            <X className="h-3 w-3 text-surface-ink-muted" aria-hidden />
            <span className="sr-only">Remove {chip.label} filter</span>
          </button>
        ))}
      </div>
      {chips.length > 1 ? (
        <button
          type="button"
          onClick={clearAll}
          className="flex-shrink-0 whitespace-nowrap text-xs font-semibold text-joy-600 underline underline-offset-2"
        >
          Clear all
        </button>
      ) : null}
    </div>
  );
}
