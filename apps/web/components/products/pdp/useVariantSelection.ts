'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PDPView, ProductViewVariant } from '@repo/types';
import { extractOptions, resolveVariant } from './VariantSelector';
import { VARIANT_PARAM } from '@/lib/seo/product-group';

export interface VariantSelection {
  /** Option axis → chosen value, e.g. `{ color: 'Black' }`. Empty for SKU-only products. */
  selections: Record<string, string>;
  /** Resolved variant, or undefined while the option combination is incomplete. */
  selectedVariant: ProductViewVariant | undefined;
  selectedVariantId: string;
  /** True when variants expose option axes (colour/size) rather than bare SKUs. */
  hasOptions: boolean;
  selectOption: (optionCode: string, value: string) => void;
  /** Pick a variant directly — used by the SKU-only variant picker. */
  selectVariant: (variant: ProductViewVariant) => void;
}

/**
 * Single source of truth for which variant the shopper is looking at.
 *
 * This deliberately lives ABOVE both the buy box and the gallery. Previously
 * the buy box owned the state and told the hero about it from a `useEffect`,
 * which meant the swatch and the gallery updated in two different renders —
 * so there was always one frame where the selected colour and the photos on
 * screen disagreed. Owning it here makes the change atomic.
 */
export function useVariantSelection(product: PDPView): VariantSelection {
  const variants = product.variants;
  const options = useMemo(() => extractOptions(variants), [variants]);
  const hasOptions = options.length > 0;

  const defaultVariant = useMemo(() => {
    // A product that has option axes may also carry the wizard's auto-created
    // bare variant (attributes `{}`). Landing on that one shows the shopper no
    // colour at all and resolves to whatever media is untagged, so prefer a
    // variant that actually answers every axis.
    const codes = options.map((o) => o.code);
    const complete = (v: ProductViewVariant) =>
      codes.length === 0 || codes.every((c) => Boolean(v.attributes?.[c]));
    const pool = variants.filter(complete);
    const candidates = pool.length > 0 ? pool : variants;

    return (
      candidates.find((v) => v.isDefault && v.inventory?.inStock) ??
      candidates.find((v) => v.inventory?.inStock) ??
      candidates.find((v) => v.isDefault) ??
      candidates[0]
    );
  }, [variants, options]);

  // For SKU-only products the "selection" is just the variant id; for option
  // products it is the option map. One state field covers both.
  const [selections, setSelections] = useState<Record<string, string>>(() =>
    defaultVariant && options.length > 0 ? { ...defaultVariant.attributes } : {},
  );
  const [directVariantId, setDirectVariantId] = useState<string>(() => defaultVariant?.id ?? '');

  // `?variant=<sku>` preselects a variant. This is the URL the ProductGroup
  // structured data gives each variant. Read after mount, from the browser,
  // so the page itself never depends on the query string and stays cached.
  useEffect(() => {
    const sku = new URLSearchParams(window.location.search).get(VARIANT_PARAM);
    if (!sku) return;
    const match = variants.find((v) => v.sku.toLowerCase() === sku.toLowerCase() && v.status === 'active');
    if (!match) return;
    setDirectVariantId(match.id);
    if (Object.keys(match.attributes ?? {}).length > 0) setSelections({ ...match.attributes });
  }, [variants]);

  const selectedVariant = hasOptions
    ? resolveVariant(variants, selections)
    : (variants.find((v) => v.id === directVariantId) ?? defaultVariant);

  const selectOption = useCallback((optionCode: string, value: string) => {
    setSelections((prev) => ({ ...prev, [optionCode]: value }));
  }, []);

  const selectVariant = useCallback((variant: ProductViewVariant) => {
    setDirectVariantId(variant.id);
    setSelections({ ...variant.attributes });
  }, []);

  return {
    selections,
    selectedVariant,
    selectedVariantId: selectedVariant?.id ?? '',
    hasOptions,
    selectOption,
    selectVariant,
  };
}
