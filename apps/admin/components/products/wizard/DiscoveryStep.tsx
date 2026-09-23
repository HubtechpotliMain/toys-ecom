'use client';

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Info, Sparkles } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Badge } from '@repo/ui/badge';
import { Input } from '@repo/ui/input';
import { discoveryApi } from '@/lib/api';
import { cn } from '@repo/ui/utils';

// ─── Types ───────────────────────────────────────────────────────────────────

interface DimensionRow {
  id: string;
  type: string;
  slug: string;
  name: string;
  metadata?: Record<string, unknown> | null;
}

interface DimensionGroup {
  type: string;
  label: string;
  dims: DimensionRow[];
}

type AutoSource = 'budget' | 'age';

// ─── Auto-suggestion logic ────────────────────────────────────────────────────

function suggestFromBudget(
  price: number,
  dims: DimensionRow[],
): Set<string> {
  const ids = new Set<string>();
  for (const dim of dims) {
    if (dim.type !== 'budget') continue;
    const meta = dim.metadata ?? {};
    const min = typeof meta['priceMin'] === 'number' ? meta['priceMin'] : 0;
    const max = typeof meta['priceMax'] === 'number' ? meta['priceMax'] : Infinity;
    if (price >= min && price <= max) ids.add(dim.id);
  }
  return ids;
}

function suggestFromAge(
  ageMinMonths: number | null,
  ageMaxMonths: number | null,
  dims: DimensionRow[],
): Set<string> {
  if (ageMinMonths == null && ageMaxMonths == null) return new Set();
  const ids = new Set<string>();
  for (const dim of dims) {
    if (dim.type !== 'age') continue;
    const meta = dim.metadata ?? {};
    const dimMin = typeof meta['ageMin'] === 'number' ? meta['ageMin'] : null;
    const dimMax = typeof meta['ageMax'] === 'number' ? meta['ageMax'] : null;
    if (dimMin == null || dimMax == null) continue;
    const productMin = ageMinMonths ?? 0;
    const productMax = ageMaxMonths ?? 9999;
    // overlaps if product range intersects dimension range
    if (productMin <= dimMax && productMax >= dimMin) ids.add(dim.id);
  }
  return ids;
}

// ─── Group ordering ───────────────────────────────────────────────────────────

const TYPE_ORDER = ['age', 'budget', 'interest', 'occasion', 'trending'] as const;
const TYPE_LABELS: Record<string, string> = {
  age: 'Age Group',
  budget: 'Budget',
  interest: 'Interest',
  occasion: 'Occasion',
  trending: 'Trending & Editorial',
};
const TYPE_HINTS: Record<string, string> = {
  age: 'Suggested automatically from product age range.',
  budget: 'Suggested automatically from selling price.',
  interest: 'Choose one or more play interests. These are manually curated.',
  occasion: 'What occasions is this product suitable for?',
  trending: 'Editorial collections — curated by merchandising team.',
};
// Age is curated by the operator (it is what the storefront age filter uses);
// only budget is derived automatically from the selling price.
const AUTO_TYPES = new Set<AutoSource>(['budget']);

// ─── Single dimension checkbox ────────────────────────────────────────────────

function DimCheckbox({
  dim,
  checked,
  autoSuggested,
  onChange,
}: {
  dim: DimensionRow;
  checked: boolean;
  autoSuggested: boolean;
  onChange: (id: string, on: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted/50 transition-colors">
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
        checked={checked}
        onChange={(e) => onChange(dim.id, e.target.checked)}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium leading-tight">{dim.name}</span>
        {autoSuggested && checked && (
          <span className="flex items-center gap-1 text-xs text-emerald-600">
            <Sparkles className="h-3 w-3" />
            Auto-detected
          </span>
        )}
        {autoSuggested && !checked && (
          <span className="text-xs text-muted-foreground">Suggested — unchecked by you</span>
        )}
      </span>
    </label>
  );
}

// ─── Dimension group section ──────────────────────────────────────────────────

function DimGroup({
  group,
  selected,
  autoSuggested,
  onToggle,
}: {
  group: DimensionGroup;
  selected: Set<string>;
  autoSuggested: Set<string>;
  onToggle: (id: string, on: boolean) => void;
}) {
  const [open, setOpen] = useState(true);
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    if (!search.trim()) return group.dims;
    const q = search.toLowerCase();
    return group.dims.filter((d) => d.name.toLowerCase().includes(q));
  }, [group.dims, search]);

  const checkedCount = group.dims.filter((d) => selected.has(d.id)).length;
  const isAuto = AUTO_TYPES.has(group.type as AutoSource);

  return (
    <div className="rounded-lg border">
      <button
        type="button"
        className="flex w-full items-center justify-between px-4 py-3 text-left"
        onClick={() => setOpen((o) => !o)}
      >
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sm">{group.label}</span>
          {isAuto && (
            <Badge variant="secondary" className="text-xs px-1.5 py-0">
              Auto
            </Badge>
          )}
          {checkedCount > 0 && (
            <Badge className="text-xs px-1.5 py-0 bg-primary/10 text-primary border-primary/20">
              {checkedCount} selected
            </Badge>
          )}
        </div>
        {open ? (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        )}
      </button>

      {open && (
        <div className="border-t px-2 pb-3">
          {TYPE_HINTS[group.type] && (
            <p className="flex items-start gap-1.5 px-2 pt-2 pb-1 text-xs text-muted-foreground">
              <Info className="mt-0.5 h-3 w-3 shrink-0" />
              {TYPE_HINTS[group.type]}
            </p>
          )}
          {group.dims.length > 6 && (
            <div className="px-2 pb-2 pt-1">
              <Input
                placeholder={`Search ${group.label.toLowerCase()}…`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 text-sm"
              />
            </div>
          )}
          <div className="space-y-0.5">
            {filtered.map((dim) => (
              <DimCheckbox
                key={dim.id}
                dim={dim}
                checked={selected.has(dim.id)}
                autoSuggested={autoSuggested.has(dim.id)}
                onChange={onToggle}
              />
            ))}
            {filtered.length === 0 && (
              <p className="px-2 py-3 text-sm text-muted-foreground">No matches.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface DiscoveryStepProps {
  productId: string | undefined;
  /** Selling price in rupees, for budget auto-suggestion */
  basePrice: string;
  /** Product age range in months, for age auto-suggestion */
  ageMinMonths?: number | null;
  ageMaxMonths?: number | null;
}

export type DiscoveryStepHandle = {
  /** Trigger the step's save. Returns true on success. */
  save: () => Promise<boolean>;
};

export const DiscoveryStep = forwardRef<DiscoveryStepHandle, DiscoveryStepProps>(
  function DiscoveryStep({
    productId,
    basePrice,
    ageMinMonths,
    ageMaxMonths,
  }: DiscoveryStepProps, ref) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [initialLoaded, setInitialLoaded] = useState(false);

  // Load all discovery dimensions
  const dimsQ = useQuery({
    queryKey: ['discovery', 'all-dims'],
    queryFn: async () => {
      const res = await discoveryApi.list();
      return (res.data ?? []) as DimensionRow[];
    },
    staleTime: 5 * 60 * 1000,
  });

  // Load existing memberships for this product
  const membershipsQ = useQuery({
    enabled: !!productId,
    queryKey: ['discovery', 'product-memberships', productId],
    queryFn: async () => {
      const res = await discoveryApi.getProductMemberships(productId!);
      return (res.data as { dimensionIds: string[] } | undefined)?.dimensionIds ?? [];
    },
  });

  // Initialise selected from existing memberships
  useEffect(() => {
    if (membershipsQ.data && !initialLoaded) {
      setSelected(new Set(membershipsQ.data));
      setInitialLoaded(true);
    }
  }, [membershipsQ.data, initialLoaded]);

  const allDims = dimsQ.data ?? [];

  // Auto-suggestions derived from product data
  const autoSuggested = useMemo<Set<string>>(() => {
    const price = parseFloat(basePrice);
    const budgetSuggestions = isNaN(price) ? new Set<string>() : suggestFromBudget(price, allDims);
    const ageSuggestions = suggestFromAge(ageMinMonths ?? null, ageMaxMonths ?? null, allDims);
    return new Set([...budgetSuggestions, ...ageSuggestions]);
  }, [basePrice, ageMinMonths, ageMaxMonths, allDims]);

  // Apply auto-suggestions once dims load (only if not already initialised from memberships)
  useEffect(() => {
    if (allDims.length === 0 || initialLoaded || membershipsQ.isLoading) return;
    if (!productId) {
      setSelected(autoSuggested);
      setInitialLoaded(true);
    }
  }, [allDims, autoSuggested, initialLoaded, productId, membershipsQ.isLoading]);

  const handleToggle = useCallback((id: string, on: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!productId) return;
      await discoveryApi.setProductMemberships(productId, [...selected]);
    },
  });

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (!productId) return false;
    try {
      await saveMutation.mutateAsync();
      return true;
    } catch {
      return false;
    }
  }, [productId, saveMutation]);

  useImperativeHandle(ref, () => ({ save: handleSave }), [handleSave]);

  // Group dimensions by type in the configured order
  const groups = useMemo<DimensionGroup[]>(() => {
    const byType = new Map<string, DimensionRow[]>();
    for (const dim of allDims) {
      if (!byType.has(dim.type)) byType.set(dim.type, []);
      byType.get(dim.type)!.push(dim);
    }

    const ordered: DimensionGroup[] = [];
    for (const type of TYPE_ORDER) {
      const dims = byType.get(type);
      if (dims && dims.length > 0) {
        ordered.push({ type, label: TYPE_LABELS[type] ?? type, dims });
        byType.delete(type);
      }
    }
    // Any remaining types not in order
    for (const [type, dims] of byType) {
      ordered.push({ type, label: TYPE_LABELS[type] ?? type, dims });
    }
    return ordered;
  }, [allDims]);

  // Summary of selected items
  const selectionSummary = useMemo(() => {
    return groups
      .map((g) => {
        const names = g.dims.filter((d) => selected.has(d.id)).map((d) => d.name);
        return names.length > 0 ? { label: g.label, names } : null;
      })
      .filter(Boolean) as Array<{ label: string; names: string[] }>;
  }, [groups, selected]);

  if (dimsQ.isLoading) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          Loading discovery dimensions…
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Discovery &amp; Merchandising</CardTitle>
        <p className="text-sm text-muted-foreground">
          Choose where this product should appear across Discovery pages. Age and budget are
          suggested automatically from product information.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {!productId && (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Save the product first to persist discovery assignments.
          </div>
        )}

        {/* Auto-detected summary */}
        {autoSuggested.size > 0 && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-4 py-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-700">
              <Sparkles className="h-3.5 w-3.5" />
              Auto-detected from product data
            </div>
            <div className="space-y-1">
              {allDims
                .filter((d) => autoSuggested.has(d.id))
                .map((d) => (
                  <div key={d.id} className="flex items-center gap-2 text-sm text-emerald-800">
                    <span className="font-medium">{d.name}</span>
                    <span className="text-xs text-emerald-600">
                      {d.type === 'budget' ? `· from price ₹${basePrice}` : `· from age range`}
                    </span>
                    {selected.has(d.id) ? (
                      <span className="ml-auto text-xs font-semibold text-emerald-600">✓ On</span>
                    ) : (
                      <span className="ml-auto text-xs text-muted-foreground">Unchecked</span>
                    )}
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Dimension groups */}
        <div className="space-y-3">
          {groups.map((group) => (
            <DimGroup
              key={group.type}
              group={group}
              selected={selected}
              autoSuggested={autoSuggested}
              onToggle={handleToggle}
            />
          ))}
          {groups.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No discovery dimensions configured yet. Set them up in the Discovery CMS.
            </p>
          )}
        </div>

        {/* Selection summary */}
        {selectionSummary.length > 0 && (
          <div className="rounded-lg border bg-muted/30 px-4 py-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Selection summary
            </p>
            <div className="space-y-1">
              {selectionSummary.map(({ label, names }) => (
                <div key={label} className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
                  <span className="font-medium text-muted-foreground">{label}:</span>
                  <span>{names.join(', ')}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <Button
          disabled={saveMutation.isPending || !productId}
          onClick={() => saveMutation.mutate()}
          className="w-full sm:w-auto"
        >
          {saveMutation.isPending ? 'Saving…' : 'Save Discovery'}
        </Button>
        {saveMutation.isSuccess && (
          <p className="text-sm text-emerald-600">Discovery assignments saved.</p>
        )}
        {saveMutation.isError && (
          <p className="text-sm text-destructive">Failed to save. Please try again.</p>
        )}
      </CardContent>
    </Card>
  );
});
