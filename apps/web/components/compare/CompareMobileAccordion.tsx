'use client';

import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import type { ProductPagePayload } from '@repo/types';
import { formatPrice } from '@/lib/format';
import { rowsAreDifferent } from '@/lib/compare-utils';
import { cn } from '@/lib/utils';

interface CompareMobileAccordionProps {
  products: ProductPagePayload[];
  showDiffOnly?: boolean;
}

export function CompareMobileAccordion({ products, showDiffOnly = false }: CompareMobileAccordionProps) {
  const rows = [
    { label: 'Price', values: products.map((p) => formatPrice(p.basePrice)) },
    {
      label: 'Rating',
      values: products.map((p) =>
        p.reviewSummary.reviewCount > 0 ? p.reviewSummary.averageRating.toFixed(1) : '—',
      ),
    },
    {
      label: 'Age',
      values: products.map((p) =>
        p.ageMin != null && p.ageMax != null ? `${p.ageMin}–${p.ageMax} yrs` : '—',
      ),
    },
    { label: 'Brand', values: products.map((p) => p.brand?.name ?? '—') },
    { label: 'Stock', values: products.map((p) => (p.inStock ? 'In stock' : 'Out of stock')) },
  ].filter((row) => !showDiffOnly || rowsAreDifferent(row.values));

  return (
    <div className="space-y-4 md:hidden print:hidden">
      <div className="flex gap-3 overflow-x-auto pb-2">
        {products.map((p) => (
          <Link key={p.id} href={`/products/${p.slug}`} className="min-w-[120px] shrink-0 text-sm font-medium">
            {p.name}
          </Link>
        ))}
      </div>
      <div className="divide-y rounded-friendly border">
        {rows.map((row) => (
          <details key={row.label} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between p-3 font-medium [&::-webkit-details-marker]:hidden">
              {row.label}
              <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="space-y-2 border-t px-3 pb-3 pt-2">
              {products.map((p, i) => (
                <li key={p.id} className="flex justify-between gap-2 text-sm">
                  <span className="truncate text-muted-foreground">{p.name}</span>
                  <span className={cn('shrink-0 font-medium')}>{row.values[i]}</span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </div>
  );
}
