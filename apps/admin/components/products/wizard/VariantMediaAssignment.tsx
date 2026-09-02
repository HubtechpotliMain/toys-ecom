'use client';

import { useMemo } from 'react';
import { toggleVariantMediaAssignment, type VariantMediaAssignmentRow } from '@repo/types';
import { variantLabel } from './variant-builder-utils';

export type VariantMediaRow = VariantMediaAssignmentRow;

type VariantOption = {
  id: string;
  sku: string;
  attributes?: Record<string, string> | null;
};

type VariantMediaAssignmentProps = {
  mediaRows: VariantMediaRow[];
  variants: VariantOption[];
  focusVariantId?: string | null;
  onChange: (rows: VariantMediaRow[]) => void;
};

function isAssigned(rows: VariantMediaRow[], variantId: string | null, assetId: string) {
  return rows.some((r) => r.assetId === assetId && (r.variantId ?? null) === variantId);
}

export function VariantMediaAssignment({
  mediaRows,
  variants,
  focusVariantId,
  onChange,
}: VariantMediaAssignmentProps) {
  const library = useMemo(() => {
    const byAsset = new Map<string, VariantMediaRow>();
    for (const row of mediaRows) {
      if (!byAsset.has(row.assetId)) byAsset.set(row.assetId, row);
    }
    return Array.from(byAsset.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [mediaRows]);

  if (!library.length || !variants.length) return null;

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div>
        <h3 className="text-sm font-semibold">Variant media assignment</h3>
        <p className="text-xs text-muted-foreground">
          Assign uploaded images to exact variants. Save media roles when done.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {library.map((item, i) => (
          <div key={item.assetId} className="w-16 text-center">
            {item.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.url} alt="" className="aspect-square w-16 rounded border object-cover" />
            ) : (
              <div className="flex aspect-square w-16 items-center justify-center rounded border bg-muted text-[10px]">
                {i + 1}
              </div>
            )}
            <p className="mt-1 text-[10px] text-muted-foreground">Image {i + 1}</p>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {variants.map((variant) => {
          const label = variantLabel(variant.attributes ?? null, variant.sku);
          const highlighted = focusVariantId === variant.id;
          return (
            <div
              key={variant.id}
              className={highlighted ? 'rounded-md border border-amber-300 bg-amber-50/50 p-2' : 'p-1'}
            >
              <p className="mb-2 text-sm font-medium">{label}</p>
              <div className="flex flex-wrap gap-3">
                {library.map((item, i) => {
                  const checked = isAssigned(mediaRows, variant.id, item.assetId);
                  return (
                    <label key={item.assetId} className="flex cursor-pointer items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          onChange(
                            toggleVariantMediaAssignment(
                              mediaRows,
                              item.assetId,
                              variant.id,
                              e.target.checked,
                            ),
                          )
                        }
                      />
                      Image {i + 1}
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
