'use client';

import Link from 'next/link';
import Image from 'next/image';
import { X } from 'lucide-react';
import type { PDPView } from '@repo/types';
import { Button } from '@repo/ui/button';
import { formatPrice } from '@/lib/format';
import { rowsAreDifferent } from '@/lib/compare-utils';
import { cn } from '@/lib/utils';
import { pdpMediaImages } from '@/lib/product-view/adapters';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface CompareTableProps {
  products: PDPView[];
  showDiffOnly?: boolean;
  onRemove: (productId: string) => void;
}

type RowDef = {
  label: string;
  getValue: (p: PDPView) => string;
};

const ROWS: RowDef[] = [
  { label: 'Price', getValue: (p) => formatPrice(p.pricing.sellingPrice) },
  {
    label: 'Rating',
    getValue: (p) =>
      p.reviews.summary.reviewCount > 0
        ? `${p.reviews.summary.averageRating.toFixed(1)} (${p.reviews.summary.reviewCount})`
        : '—',
  },
  {
    label: 'Age range',
    getValue: (p) =>
      p.general.ageMin != null && p.general.ageMax != null
        ? `${p.general.ageMin}–${p.general.ageMax} yrs`
        : '—',
  },
  { label: 'Brand', getValue: (p) => p.general.brand?.name ?? '—' },
  { label: 'Category', getValue: (p) => p.general.category.name },
  {
    label: 'In stock',
    getValue: (p) => (p.variants.some((v) => v.inventory.inStock) ? 'Yes' : 'No'),
  },
  { label: 'GST rate', getValue: (p) => `${p.pricing.gstRate}%` },
];

export function CompareTable({ products, showDiffOnly = false, onRemove }: CompareTableProps) {
  const specKeys = Array.from(new Set(products.flatMap((p) => p.specifications.map((s) => s.key)))).sort();

  const visibleRows = ROWS.filter((row) => {
    if (!showDiffOnly) return true;
    return rowsAreDifferent(products.map(row.getValue));
  });

  const visibleSpecs = specKeys.filter((key) => {
    if (!showDiffOnly) return true;
    const values = products.map((p) => p.specifications.find((s) => s.key === key)?.value ?? '');
    return rowsAreDifferent(values);
  });

  if (!products.length) return null;

  return (
    <div className="hidden overflow-x-auto md:block print:block">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-background p-3 text-left font-medium">Attribute</th>
            {products.map((p) => {
              const thumb = pdpMediaImages(p)[0]?.url ?? null;
              return (
                <th key={p.id} className="min-w-[160px] p-3 text-left align-top">
                  <div className="relative space-y-2">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="absolute -right-1 -top-1 h-7 w-7"
                      aria-label={`Remove ${p.general.name}`}
                      onClick={() => onRemove(p.id)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                    <div className="relative mx-auto h-24 w-24 overflow-hidden rounded-friendly bg-muted">
                      {thumb ? (
                        <Image src={thumb} alt={p.general.name} fill className="object-cover" sizes="96px" unoptimized={!isOptimizableImageHost(thumb)} />
                      ) : null}
                    </div>
                    <Link href={`/products/${p.slug}`} className="line-clamp-2 font-medium hover:text-primary">
                      {p.general.name}
                    </Link>
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {visibleRows.map((row) => (
            <tr key={row.label} className="border-t">
              <td className="sticky left-0 z-10 bg-background p-3 font-medium text-muted-foreground">{row.label}</td>
              {products.map((p) => (
                <td key={p.id} className={cn('p-3', row.label === 'Price' && 'font-semibold')}>
                  {row.getValue(p)}
                </td>
              ))}
            </tr>
          ))}
          {visibleSpecs.map((key) => (
            <tr key={key} className="border-t">
              <td className="sticky left-0 z-10 bg-background p-3 font-medium text-muted-foreground">{key}</td>
              {products.map((p) => (
                <td key={p.id} className="p-3">
                  {p.specifications.find((s) => s.key === key)?.value ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
