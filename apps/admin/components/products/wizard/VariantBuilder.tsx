'use client';

/**
 * Variant Lifecycle Manager — FEATURE COMPLETE / FROZEN.
 * Future changes require evidence from live catalog operators (same bar as Product Wizard freeze).
 */

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Badge } from '@repo/ui/badge';
import { cn } from '@repo/ui/utils';
import { inventoryApi, plmApi, pricingApi, productsApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import {
  COLOR_SUGGESTIONS,
  VARIATION_PRESETS,
  cartesianCombos,
  colorHex,
  compareKey,
  computeDraftDiff,
  customerSaves,
  existingComboKeys,
  naturalValueSort,
  slugifyCode,
  suggestionsFor,
  variantLabel,
  type DraftOption,
  type DraftValue,
} from './variant-builder-utils';

type LifecycleVariant = {
  id: string;
  sku: string;
  barcode?: string | null;
  price: string;
  compareAtPrice?: string | null;
  mrp?: string | null;
  costPrice?: string | null;
  attributes?: Record<string, unknown> | null;
  isActive?: boolean;
  lifecycleStatus?: string;
  stockQty?: number | null;
  imageUrl?: string | null;
  hasOrders?: boolean;
  locked?: boolean;
  health?: 'complete' | 'missing_price' | 'missing_barcode' | 'missing_image';
};

type ActivityItem = {
  id: string;
  type: string;
  action: string;
  summary: string;
  createdAt: string;
};

function msg(e: unknown, fallback: string) {
  return getQueryErrorMessage(e) || fallback;
}

/** Collapse duplicate option axes (same code) into one — defensive against bad data / races. */
function dedupeOptionsByCode(options: DraftOption[]): DraftOption[] {
  const byCode = new Map<string, DraftOption>();
  for (const o of options) {
    const code = o.code.trim().toLowerCase();
    const existing = byCode.get(code);
    if (!existing) {
      byCode.set(code, { ...o, code, values: [...o.values] });
      continue;
    }
    const seen = new Set(existing.values.map((v) => compareKey(v.value)));
    for (const v of o.values) {
      if (seen.has(compareKey(v.value))) continue;
      seen.add(compareKey(v.value));
      existing.values.push(v);
    }
    existing.values.sort((a, b) => naturalValueSort(a.value, b.value, code));
    // Prefer the option that already has the most server values / stable id
    if ((o.values.length > existing.values.length && !o.id.startsWith('draft:')) || existing.id.startsWith('draft:')) {
      existing.id = o.id;
      existing.name = o.name || existing.name;
    }
  }
  return [...byCode.values()].sort((a, b) => a.sortOrder - b.sortOrder);
}

export type VariantBuilderHandle = {
  /** Persist pending chip/config changes and create missing variants. Returns false on failure. */
  applyPending: () => Promise<boolean>;
  hasPending: () => boolean;
};

function HealthBadge({ health }: { health?: LifecycleVariant['health'] }) {
  if (health === 'missing_price') {
    return <Badge className="bg-red-100 text-red-800 hover:bg-red-100">Missing Price</Badge>;
  }
  if (health === 'missing_barcode') {
    return <Badge className="bg-orange-100 text-orange-800 hover:bg-orange-100">Missing Barcode</Badge>;
  }
  if (health === 'missing_image') {
    return <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100">Missing Image</Badge>;
  }
  return <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Complete</Badge>;
}

function StatusCell({ v }: { v: LifecycleVariant }) {
  const status = !v.isActive || v.lifecycleStatus === 'disabled' ? 'disabled' : v.lifecycleStatus === 'new' ? 'new' : 'active';
  if (status === 'disabled') {
    return <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">⚪ Disabled</span>;
  }
  if (status === 'new') {
    return <span className="inline-flex items-center gap-1 text-xs text-sky-700">🔵 New</span>;
  }
  return <span className="inline-flex items-center gap-1 text-xs text-emerald-700">🟢 Active</span>;
}

function Swatch({ value }: { value: string }) {
  const hex = colorHex(value);
  if (!hex) return null;
  return (
    <span
      className="inline-block h-3 w-3 shrink-0 rounded-full border border-black/10"
      style={{ backgroundColor: hex }}
      title={value}
    />
  );
}

export const VariantBuilder = forwardRef<
  VariantBuilderHandle,
  {
    productId: string;
    basePrice?: string;
    onOpenMedia?: (variantId: string) => void;
    onToast?: (kind: 'success' | 'error', message: string) => void;
    onDirtyChange?: (dirty: boolean) => void;
  }
>(function VariantBuilder({ productId, basePrice, onOpenMedia, onToast, onDirtyChange }, ref) {
  const [liveOptions, setLiveOptions] = useState<DraftOption[]>([]);
  const [draftOptions, setDraftOptions] = useState<DraftOption[]>([]);
  const [variants, setVariants] = useState<LifecycleVariant[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [chipInputs, setChipInputs] = useState<Record<string, string>>({});
  const [chipErrors, setChipErrors] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkStock, setBulkStock] = useState('');
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [undoDisable, setUndoDisable] = useState<{ id: string; until: number } | null>(null);
  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const stockTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const stockSnap = useRef<Record<string, number>>({});
  const addingRef = useRef(false);

  const toast = useCallback(
    (kind: 'success' | 'error', message: string) => {
      onToast?.(kind, message);
    },
    [onToast],
  );

  const reload = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    try {
      const [optRes, varRes, actRes] = await Promise.all([
        plmApi.listOptions(productId),
        plmApi.listVariantsLifecycle(productId),
        plmApi.activity(productId, 20).catch(() => ({ data: [] })),
      ]);
      const opts = ((optRes.data ?? []) as Array<{ id: string; code: string; name: string; sortOrder?: number }>);
      const withValues: DraftOption[] = await Promise.all(
        opts.map(async (o) => {
          const vr = await plmApi.listOptionValues(o.id);
          const values = ((vr.data ?? []) as Array<{ id: string; value: string; sortOrder?: number }>)
            .slice()
            .sort((a, b) => naturalValueSort(a.value, b.value, o.code))
            .map(
              (v): DraftValue => ({
                id: v.id,
                serverId: v.id,
                value: v.value,
                originalValue: v.value,
                sortOrder: v.sortOrder ?? 0,
              }),
            );
          return {
            id: o.id,
            code: o.code,
            name: o.name,
            sortOrder: o.sortOrder ?? 0,
            values,
          };
        }),
      );
      setLiveOptions(dedupeOptionsByCode(withValues));
      setDraftOptions(structuredClone(dedupeOptionsByCode(withValues)));
      setVariants((varRes.data ?? []) as LifecycleVariant[]);
      setActivity((actRes.data ?? []) as ActivityItem[]);
      setSelected(new Set());
      setShowReview(false);
    } catch (e) {
      toast('error', msg(e, 'Could not load variants'));
    } finally {
      setLoading(false);
    }
  }, [productId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const diff = useMemo(
    () => computeDraftDiff(liveOptions, draftOptions, variants),
    [liveOptions, draftOptions, variants],
  );

  const previewCombos = useMemo(() => {
    const all = cartesianCombos(draftOptions);
    const existing = existingComboKeys(variants);
    return all.filter((c) => !existing.has(c.key));
  }, [draftOptions, variants]);

  const counts = useMemo(() => {
    let active = 0;
    let disabled = 0;
    let neu = 0;
    for (const v of variants) {
      if (!v.isActive || v.lifecycleStatus === 'disabled') disabled += 1;
      else if (v.lifecycleStatus === 'new') neu += 1;
      else active += 1;
    }
    return { active, disabled, neu };
  }, [variants]);

  const hasDraftChanges =
    diff.renames.length > 0 || diff.adds.length > 0 || diff.removes.length > 0 || previewCombos.length > 0;

  useEffect(() => {
    onDirtyChange?.(hasDraftChanges);
  }, [hasDraftChanges, onDirtyChange]);

  const addVariation = async (code: string, name: string) => {
    if (!productId || addingRef.current) return;
    const normalized = code.trim().toLowerCase();
    if (draftOptions.some((o) => o.code.trim().toLowerCase() === normalized)) {
      toast('error', `${name} is already added`);
      return;
    }
    addingRef.current = true;
    setBusy(true);
    try {
      await plmApi.upsertOption(productId, { code: normalized, name, sortOrder: draftOptions.length });
      await reload();
      toast('success', `${name} added`);
    } catch (e) {
      toast('error', msg(e, 'Could not add variation'));
    } finally {
      setBusy(false);
      addingRef.current = false;
    }
  };

  const addCustomVariation = async () => {
    const name = window.prompt('Variation name (e.g. Battery Type, Edition)');
    if (!name?.trim()) return;
    await addVariation(slugifyCode(name), name.trim());
  };

  const tryAddChip = (optionId: string, raw: string) => {
    const value = raw.trim();
    if (!value) return;
    setDraftOptions((prev) =>
      prev.map((o) => {
        if (o.id !== optionId) return o;
        const exists = o.values.some((v) => !v.removed && compareKey(v.value) === compareKey(value));
        if (exists) {
          setChipErrors((e) => ({ ...e, [optionId]: `"${value}" already exists.` }));
          return o;
        }
        setChipErrors((e) => {
          const next = { ...e };
          delete next[optionId];
          return next;
        });
        const isColor = o.code === 'color';
        const suggestionHit =
          suggestionsFor(o.code).find((s) => compareKey(s) === compareKey(value)) ?? value;
        return {
          ...o,
          values: [
            ...o.values,
            {
              id: `draft:${crypto.randomUUID()}`,
              value: isColor || suggestionsFor(o.code).length ? suggestionHit : value,
              sortOrder: o.values.length,
              isNew: true,
            },
          ].sort((a, b) => naturalValueSort(a.value, b.value, o.code)),
        };
      }),
    );
    setChipInputs((i) => ({ ...i, [optionId]: '' }));
  };

  const renameChip = (optionId: string, valueId: string, nextLabel: string) => {
    const trimmed = nextLabel.trim();
    if (!trimmed) return;
    setDraftOptions((prev) =>
      prev.map((o) => {
        if (o.id !== optionId) return o;
        const dup = o.values.some(
          (v) => v.id !== valueId && !v.removed && compareKey(v.value) === compareKey(trimmed),
        );
        if (dup) {
          setChipErrors((e) => ({ ...e, [optionId]: `"${trimmed}" already exists.` }));
          return o;
        }
        setChipErrors((e) => {
          const n = { ...e };
          delete n[optionId];
          return n;
        });
        return {
          ...o,
          values: o.values.map((v) => (v.id === valueId ? { ...v, value: trimmed } : v)),
        };
      }),
    );
  };

  const removeChip = (optionId: string, valueId: string) => {
    setDraftOptions((prev) =>
      prev.map((o) => {
        if (o.id !== optionId) return o;
        return {
          ...o,
          values: o.values
            .map((v) => {
              if (v.id !== valueId) return v;
              if (v.isNew) return null;
              return { ...v, removed: true };
            })
            .filter(Boolean) as DraftValue[],
        };
      }),
    );
  };

  const applyChanges = useCallback(async (): Promise<boolean> => {
    if (!productId) return true;

    let working = draftOptions.map((o) => ({ ...o, values: [...o.values] }));
    for (const [optionId, raw] of Object.entries(chipInputs)) {
      const value = raw?.trim();
      if (!value) continue;
      working = working.map((o) => {
        if (o.id !== optionId) return o;
        const exists = o.values.some((v) => !v.removed && compareKey(v.value) === compareKey(value));
        if (exists) return o;
        return {
          ...o,
          values: [
            ...o.values,
            {
              id: `draft:${typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`}`,
              value,
              sortOrder: o.values.length,
              isNew: true,
            },
          ],
        };
      });
    }

    const currentDiff = computeDraftDiff(liveOptions, working, variants);
    const currentPreview = cartesianCombos(working).filter(
      (c) => !existingComboKeys(variants).has(c.key),
    );
    const pending =
      currentDiff.renames.length > 0 ||
      currentDiff.adds.length > 0 ||
      currentDiff.removes.length > 0 ||
      currentPreview.length > 0;
    if (!pending) return true;

    setBusy(true);
    try {
      const addsForApi: Array<{ optionId: string; value: string }> = [];
      for (const o of working) {
        for (const v of o.values) {
          if (v.isNew && !v.removed && !o.id.startsWith('draft:')) {
            addsForApi.push({ optionId: o.id, value: v.value });
          }
        }
      }

      const started = Date.now();
      const summary = await plmApi.applyVariantConfig(productId, {
        renames: currentDiff.renames.map((r) => ({ valueId: r.valueId, newValue: r.newValue })),
        adds: addsForApi,
        removes: currentDiff.removes.map((r) => ({ valueId: r.valueId })),
        createMissing: true,
      });
      const data = summary.data as { created?: number; renamed?: number; added?: number; disabled?: number };
      setChipInputs({});

      // Persist succeeded — reload is best-effort (persist ≠ reload)
      try {
        await reload();
        toast(
          'success',
          `Saved variants — ${data?.created ?? 0} new, ${data?.added ?? 0} values, ${data?.renamed ?? 0} renamed`,
        );
      } catch {
        toast(
          'error',
          'Saved successfully. Couldn\'t refresh preview. Retry',
        );
      }

      // eslint-disable-next-line no-console
      console.info(
        JSON.stringify({
          msg: 'variant_apply',
          productId,
          ok: true,
          durationMs: Date.now() - started,
          created: data?.created ?? 0,
        }),
      );
      return true;
    } catch (e) {
      toast('error', msg(e, 'Could not save variants. Retry'));
      return false;
    } finally {
      setBusy(false);
    }
  }, [chipInputs, draftOptions, liveOptions, productId, reload, toast, variants]);

  useImperativeHandle(
    ref,
    () => ({
      applyPending: () => applyChanges(),
      hasPending: () => hasDraftChanges,
    }),
    [applyChanges, hasDraftChanges],
  );

  const scheduleSave = (variantId: string, patch: Record<string, unknown>, alsoPrice?: boolean) => {
    if (saveTimers.current[variantId]) clearTimeout(saveTimers.current[variantId]);
    saveTimers.current[variantId] = setTimeout(async () => {
      try {
        if (alsoPrice) {
          // Only the keys actually present are forwarded: the API treats an
          // absent key as "leave alone" and an explicit null as "clear", so a
          // single-field edit can no longer blank its neighbours.
          await pricingApi.bulkVariantPricing([
            {
              variantId,
              ...('price' in patch ? { price: String(patch.price) } : {}),
              ...('mrp' in patch ? { mrp: patch.mrp == null ? null : String(patch.mrp) } : {}),
              ...('compareAtPrice' in patch
                ? { compareAtPrice: patch.compareAtPrice == null ? null : String(patch.compareAtPrice) }
                : {}),
              reason: 'variant_builder_autosave',
            },
          ]);
        }
        const rest = { ...patch };
        delete rest.price;
        delete rest.mrp;
        delete rest.compareAtPrice;
        if (Object.keys(rest).length) {
          await productsApi.updateVariant(productId, variantId, rest);
        }
        setRowErrors((e) => {
          const n = { ...e };
          delete n[variantId];
          return n;
        });
      } catch (e) {
        setRowErrors((err) => ({ ...err, [variantId]: msg(e, 'Save failed') }));
      }
    }, 500);
  };

  const updateLocal = (id: string, patch: Partial<LifecycleVariant>, validate?: () => string | null) => {
    const err = validate?.();
    if (err) {
      setRowErrors((e) => ({ ...e, [id]: err }));
      return;
    }
    setVariants((prev) => prev.map((v) => (v.id === id ? { ...v, ...patch } : v)));
    const apiPatch: Record<string, unknown> = {};
    if (patch.sku != null) apiPatch.sku = patch.sku;
    if (patch.barcode != null) apiPatch.barcode = patch.barcode;
    // Selling price is NOT NULL: an empty box means the operator is mid-edit,
    // so hold the write rather than sending a value the API must reject.
    if (patch.price != null && String(patch.price).trim() !== '') apiPatch.price = patch.price;
    // MRP and compare-at are nullable — an empty box is a deliberate "clear",
    // and must reach the API as null so the stored value is actually removed.
    if (patch.mrp !== undefined) apiPatch.mrp = String(patch.mrp ?? '').trim() === '' ? null : patch.mrp;
    if (patch.compareAtPrice !== undefined) {
      apiPatch.compareAtPrice =
        String(patch.compareAtPrice ?? '').trim() === '' ? null : patch.compareAtPrice;
    }
    const priceKeys = 'price' in apiPatch || 'mrp' in apiPatch || 'compareAtPrice' in apiPatch;
    scheduleSave(id, apiPatch, priceKeys);
  };

  const setStock = (id: string, qty: number) => {
    if (qty < 0) {
      setRowErrors((e) => ({ ...e, [id]: 'Stock cannot be negative.' }));
      return;
    }
    if (!(id in stockSnap.current)) {
      stockSnap.current[id] = variants.find((v) => v.id === id)?.stockQty ?? 0;
    }
    setVariants((prev) => prev.map((v) => (v.id === id ? { ...v, stockQty: qty } : v)));
    if (stockTimers.current[id]) clearTimeout(stockTimers.current[id]);
    stockTimers.current[id] = setTimeout(async () => {
      const baseline = stockSnap.current[id] ?? 0;
      const change = qty - baseline;
      delete stockSnap.current[id];
      if (change === 0) return;
      try {
        await inventoryApi.adjust(id, change, 'adjustment', 'variant_builder');
        setRowErrors((e) => {
          const n = { ...e };
          delete n[id];
          return n;
        });
      } catch (e) {
        setRowErrors((err) => ({ ...err, [id]: msg(e, 'Stock update failed') }));
      }
    }, 500);
  };

  const disableVariant = async (id: string) => {
    try {
      await productsApi.updateVariant(productId, id, { isActive: false, lifecycleStatus: 'disabled' });
      setVariants((prev) =>
        prev.map((v) => (v.id === id ? { ...v, isActive: false, lifecycleStatus: 'disabled' } : v)),
      );
      setUndoDisable({ id, until: Date.now() + 5000 });
      toast('success', 'Variant disabled');
    } catch (e) {
      toast('error', msg(e, 'Could not disable'));
    }
  };

  const undoDisableAction = async () => {
    if (!undoDisable) return;
    try {
      await productsApi.updateVariant(productId, undoDisable.id, { isActive: true, lifecycleStatus: 'active' });
      setVariants((prev) =>
        prev.map((v) =>
          v.id === undoDisable.id ? { ...v, isActive: true, lifecycleStatus: 'active' } : v,
        ),
      );
      setUndoDisable(null);
      toast('success', 'Restored');
    } catch (e) {
      toast('error', msg(e, 'Undo failed'));
    }
  };

  const deleteVariant = async (id: string) => {
    const v = variants.find((x) => x.id === id);
    if (v?.locked || v?.hasOrders) {
      toast('error', 'Ordered variants cannot be deleted. Disable instead.');
      return;
    }
    if (!window.confirm('Permanently remove this variant?')) return;
    try {
      await productsApi.deleteVariant(productId, id);
      setVariants((prev) => prev.filter((x) => x.id !== id));
      toast('success', 'Variant removed');
    } catch (e) {
      toast('error', msg(e, 'Could not delete'));
    }
  };

  const addCustomVariant = async () => {
    const label = customLabel.trim();
    if (!label) return;
    setBusy(true);
    try {
      const first = variants.find((v) => Number(v.price) > 0) ?? variants[0];
      const price = first?.price || basePrice || '0';
      await productsApi.createVariant(productId, {
        label,
        attributes: { custom: label },
        price,
        mrp: first?.mrp ?? null,
        sku: undefined,
        lifecycleStatus: 'new',
      });
      setCustomLabel('');
      await reload();
      toast('success', 'Custom product variant added');
    } catch (e) {
      toast('error', msg(e, 'Could not add custom variant'));
    } finally {
      setBusy(false);
    }
  };

  const bulkSetPrice = async () => {
    const price = Number(bulkPrice);
    if (!(price > 0)) {
      toast('error', 'Selling price must be greater than ₹0.');
      return;
    }
    const ids = [...selected];
    try {
      await pricingApi.bulkVariantPricing(
        ids.map((variantId) => ({ variantId, price: String(price), reason: 'bulk_set_price' })),
      );
      setVariants((prev) => prev.map((v) => (selected.has(v.id) ? { ...v, price: String(price) } : v)));
      toast('success', `Price set on ${ids.length} variants`);
    } catch (e) {
      toast('error', msg(e, 'Bulk price failed'));
    }
  };

  const bulkSetStock = async () => {
    const qty = Number(bulkStock);
    if (!Number.isFinite(qty) || qty < 0) {
      toast('error', 'Stock cannot be negative.');
      return;
    }
    for (const id of selected) {
      await setStock(id, qty);
    }
    toast('success', `Stock set on ${selected.size} variants`);
  };

  const bulkDisable = async () => {
    for (const id of selected) {
      await disableVariant(id);
    }
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  const toggleAll = () => {
    if (selected.size === variants.length) setSelected(new Set());
    else setSelected(new Set(variants.map((v) => v.id)));
  };

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading product variants…</p>;
  }

  const ctaLabel =
    variants.length === 0 && previewCombos.length > 0
      ? 'Create Product Variants'
      : hasDraftChanges
        ? 'Apply Changes'
        : 'Create Product Variants';

  return (
    <div className="space-y-8">
      {/* CONFIGURATION */}
      <section className="space-y-4">
        <div>
          <h3 className="text-base font-semibold">Configuration</h3>
          <p className="text-sm text-muted-foreground">
            Tell us how this product varies — Color, Size, or anything your team sells.
          </p>
        </div>

        {!draftOptions.length ? (
          <div className="rounded-lg border border-dashed border-border bg-muted/20 px-6 py-8">
            <p className="mb-4 text-sm font-medium">Most products only need one variation. Choose one to begin.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {VARIATION_PRESETS.map((p) => (
                <button
                  key={p.code}
                  type="button"
                  disabled={busy}
                  onClick={() => void addVariation(p.code, p.name)}
                  className="rounded-lg border border-border bg-background px-4 py-3 text-left transition hover:border-foreground/30"
                >
                  <p className="text-sm font-semibold">{p.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{p.hint}</p>
                </button>
              ))}
            </div>
            <Button type="button" variant="outline" className="mt-4" disabled={busy} onClick={() => void addCustomVariation()}>
              + Custom variation
            </Button>
          </div>
        ) : (
          <>
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Choose a Variation</p>
              <div className="flex flex-wrap gap-2">
                {VARIATION_PRESETS.map((p) => {
                  const on = draftOptions.some((o) => o.code === p.code);
                  return (
                    <Button
                      key={p.code}
                      type="button"
                      size="sm"
                      variant={on ? 'default' : 'outline'}
                      disabled={busy || on}
                      onClick={() => void addVariation(p.code, p.name)}
                    >
                      {p.name}
                    </Button>
                  );
                })}
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void addCustomVariation()}>
                  + Custom
                </Button>
              </div>
            </div>

            {draftOptions.map((opt) => {
              const suggestions = suggestionsFor(opt.code).filter(
                (s) => !opt.values.some((v) => !v.removed && compareKey(v.value) === compareKey(s)),
              );
              return (
                <div key={opt.id} className="rounded-lg border border-border p-4">
                  <p className="mb-2 text-sm font-semibold">{opt.name}</p>
                  <div className="mb-2 flex flex-wrap gap-2">
                    {opt.values
                      .filter((v) => !v.removed)
                      .map((v) => (
                        <span
                          key={v.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs"
                        >
                          {opt.code === 'color' ? <Swatch value={v.value} /> : null}
                          <input
                            className="w-20 bg-transparent outline-none"
                            defaultValue={v.value}
                            key={`${v.id}:${v.value}`}
                            onBlur={(e) => renameChip(opt.id, v.id, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                (e.target as HTMLInputElement).blur();
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="text-muted-foreground hover:text-foreground"
                            onClick={() => removeChip(opt.id, v.id)}
                            aria-label="Remove"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      className="max-w-xs"
                      placeholder={`Add ${opt.name.toLowerCase()}… Enter`}
                      value={chipInputs[opt.id] ?? ''}
                      onChange={(e) => setChipInputs((i) => ({ ...i, [opt.id]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          tryAddChip(opt.id, chipInputs[opt.id] ?? '');
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => tryAddChip(opt.id, chipInputs[opt.id] ?? '')}
                    >
                      Add
                    </Button>
                  </div>
                  {chipErrors[opt.id] ? (
                    <p className="mt-2 text-xs text-amber-700">⚠ {chipErrors[opt.id]}</p>
                  ) : null}
                  {suggestions.length ? (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {suggestions.slice(0, 8).map((s) => (
                        <button
                          key={s}
                          type="button"
                          className="rounded-full border border-dashed border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:border-foreground/40"
                          onClick={() => tryAddChip(opt.id, s)}
                        >
                          {opt.code === 'color' ? (
                            <span className="mr-1 inline-flex items-center gap-1">
                              <Swatch value={s} />
                              {s}
                            </span>
                          ) : (
                            s
                          )}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}

            {/* Live preview */}
            {previewCombos.length > 0 ? (
              <div className="rounded-lg border border-border bg-muted/10 p-4">
                <p className="text-sm font-semibold">
                  Will create {previewCombos.length} product variant{previewCombos.length === 1 ? '' : 's'}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {variants.length
                    ? 'Only missing combinations will be created. Existing variants stay as they are.'
                    : "We'll automatically create every combination from the values you entered."}
                </p>
                <ul className="mt-3 grid max-h-48 gap-1 overflow-auto sm:grid-cols-2">
                  {previewCombos.slice(0, 48).map((c) => (
                    <li key={c.key} className="flex items-center gap-2 text-sm">
                      {c.parts.map((p, i) => (
                        <span key={`${c.key}-${p.code}`} className="inline-flex items-center gap-1">
                          {i > 0 ? <span className="text-muted-foreground">/</span> : null}
                          {p.code === 'color' || COLOR_SUGGESTIONS.some((x) => compareKey(x) === compareKey(p.value)) ? (
                            <Swatch value={p.value} />
                          ) : null}
                          <span>{p.value}</span>
                        </span>
                      ))}
                    </li>
                  ))}
                </ul>
                {previewCombos.length > 48 ? (
                  <p className="mt-2 text-xs text-muted-foreground">…and {previewCombos.length - 48} more</p>
                ) : null}
              </div>
            ) : null}

            {hasDraftChanges ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" onClick={() => setShowReview((s) => !s)}>
                  Review Changes
                </Button>
                <Button
                  type="button"
                  disabled={busy || (!previewCombos.length && !diff.renames.length && !diff.adds.length && !diff.removes.length)}
                  onClick={() => void applyChanges()}
                >
                  {busy ? 'Working…' : ctaLabel}
                </Button>
              </div>
            ) : draftOptions.some((o) => o.values.some((v) => !v.removed)) && previewCombos.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                All combinations already exist. Edit prices/stock below, or add more values to create new variants.
              </p>
            ) : null}

            {showReview && hasDraftChanges ? (
              <div className="rounded-lg border border-border p-4 text-sm">
                <p className="mb-2 font-semibold">Changes</p>
                <ul className="space-y-1 text-muted-foreground">
                  {diff.renames.map((r) => (
                    <li key={r.valueId}>
                      ✓ Rename {r.oldValue} → {r.newValue}
                    </li>
                  ))}
                  {diff.adds.map((a) => (
                    <li key={`${a.optionId}-${a.value}`}>
                      ✓ Add {a.optionName}: {a.value}
                    </li>
                  ))}
                  {diff.removes.map((r) => (
                    <li key={r.valueId}>
                      ✓ Remove {r.optionName}: {r.value} (safe delete or disable)
                    </li>
                  ))}
                  <li>✓ New variants: {previewCombos.length}</li>
                  <li>✓ Existing variants: Unaffected ({diff.existingUnaffected})</li>
                </ul>
              </div>
            ) : null}
          </>
        )}
      </section>

      {/* CATALOG */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">Catalog</h3>
            <p className="text-sm text-muted-foreground">Product Variants</p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge variant="secondary">{counts.active} Active</Badge>
            <Badge variant="secondary">{counts.neu} New</Badge>
            <Badge variant="outline">{counts.disabled} Disabled</Badge>
          </div>
        </div>

        {selected.size > 0 ? (
          <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/95 px-3 py-2 shadow-sm backdrop-blur">
            <span className="text-sm font-medium">☑ {selected.size} Selected</span>
            <Input
              className="h-8 w-28"
              placeholder="Set price"
              value={bulkPrice}
              onChange={(e) => setBulkPrice(e.target.value)}
            />
            <Button type="button" size="sm" variant="secondary" onClick={() => void bulkSetPrice()}>
              Set Price
            </Button>
            <Input
              className="h-8 w-28"
              placeholder="Set stock"
              value={bulkStock}
              onChange={(e) => setBulkStock(e.target.value)}
            />
            <Button type="button" size="sm" variant="secondary" onClick={() => void bulkSetStock()}>
              Set Stock
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => void bulkDisable()}>
              Disable
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear Selection
            </Button>
          </div>
        ) : null}

        {undoDisable && undoDisable.until > Date.now() ? (
          <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Variant disabled.
            <Button type="button" size="sm" variant="outline" onClick={() => void undoDisableAction()}>
              Undo
            </Button>
          </div>
        ) : null}

        {variants.length ? (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-2 py-2">
                    <input type="checkbox" checked={selected.size === variants.length && variants.length > 0} onChange={toggleAll} />
                  </th>
                  <th className="px-2 py-2">Variant</th>
                  <th className="px-2 py-2">Image</th>
                  <th className="px-2 py-2">SKU</th>
                  <th className="px-2 py-2">Barcode</th>
                  <th className="px-2 py-2">MRP</th>
                  <th className="px-2 py-2">Selling</th>
                  <th className="px-2 py-2">Customer Saves</th>
                  <th className="px-2 py-2">Stock</th>
                  <th className="px-2 py-2">Health</th>
                  <th className="px-2 py-2">Status</th>
                  <th className="px-2 py-2">Lock</th>
                  <th className="px-2 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {variants.map((v) => {
                  const saves = customerSaves(v.mrp, v.price);
                  const label = variantLabel(v.attributes, v.sku);
                  return (
                    <tr key={v.id} className={cn('border-b align-top', !v.isActive && 'bg-muted/20 opacity-80')}>
                      <td className="px-2 py-2">
                        <input type="checkbox" checked={selected.has(v.id)} onChange={() => toggleSelect(v.id)} />
                      </td>
                      <td className="px-2 py-2 font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          {Object.entries(v.attributes ?? {})
                            .filter(([k]) => k === 'color' || /color/i.test(k))
                            .map(([, val]) => (
                              <Swatch key={String(val)} value={String(val)} />
                            ))}
                          {label}
                        </span>
                        {rowErrors[v.id] ? <p className="mt-1 text-[11px] text-red-600">{rowErrors[v.id]}</p> : null}
                      </td>
                      <td className="px-2 py-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2 text-xs"
                          onClick={() => onOpenMedia?.(v.id)}
                        >
                          {v.imageUrl ? '🖼 Change Image' : '🖼 Add Image'}
                        </Button>
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          className="h-8 w-32 font-mono text-xs"
                          value={v.sku}
                          onChange={(e) => {
                            const sku = e.target.value;
                            const dup = variants.some((x) => x.id !== v.id && x.sku === sku);
                            updateLocal(v.id, { sku }, () => (dup ? 'Duplicate SKU.' : null));
                          }}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          className="h-8 w-28 text-xs"
                          value={v.barcode ?? ''}
                          onChange={(e) => updateLocal(v.id, { barcode: e.target.value })}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          className="h-8 w-24"
                          value={v.mrp ?? ''}
                          onChange={(e) => updateLocal(v.id, { mrp: e.target.value })}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          className="h-8 w-24"
                          value={v.price}
                          onChange={(e) => {
                            const price = e.target.value;
                            updateLocal(v.id, { price }, () => {
                              const n = Number(price);
                              if (!(n > 0)) return 'Selling price must be greater than ₹0.';
                              return null;
                            });
                          }}
                        />
                      </td>
                      <td className="px-2 py-2 text-xs text-muted-foreground">
                        {saves ? (
                          <span>
                            ₹{saves.amount} ({saves.pct}%)
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          className="h-8 w-20"
                          type="number"
                          value={v.stockQty ?? 0}
                          onChange={(e) => {
                            const qty = Number(e.target.value);
                            void setStock(v.id, qty);
                          }}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <HealthBadge health={v.health} />
                      </td>
                      <td className="px-2 py-2">
                        <StatusCell v={v} />
                      </td>
                      <td className="px-2 py-2 text-xs">
                        {v.locked || v.hasOrders ? <span title="Has orders">🔒 Ordered</span> : '—'}
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex flex-col gap-1">
                          {v.isActive !== false && v.lifecycleStatus !== 'disabled' ? (
                            <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => void disableVariant(v.id)}>
                              Disable
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              className="h-7 text-xs"
                              onClick={async () => {
                                await productsApi.updateVariant(productId, v.id, {
                                  isActive: true,
                                  lifecycleStatus: 'active',
                                });
                                setVariants((prev) =>
                                  prev.map((x) =>
                                    x.id === v.id ? { ...x, isActive: true, lifecycleStatus: 'active' } : x,
                                  ),
                                );
                              }}
                            >
                              Enable
                            </Button>
                          )}
                          {!(v.locked || v.hasOrders) ? (
                            <Button type="button" size="sm" variant="ghost" className="h-7 text-xs text-red-700" onClick={() => void deleteVariant(v.id)}>
                              Delete
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No product variants yet — add values above, then create.</p>
        )}

        <div className="flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-border p-3">
          <div className="min-w-[200px] flex-1">
            <p className="mb-1 text-xs font-medium">+ Add Custom Product Variant</p>
            <Input
              placeholder="Gift Pack, Collector Edition, Festival Pack…"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
            />
          </div>
          <Button type="button" disabled={busy || !customLabel.trim()} onClick={() => void addCustomVariant()}>
            Add
          </Button>
        </div>
      </section>

      {/* ACTIVITY */}
      <section>
        <h3 className="mb-2 text-base font-semibold">Variant Activity</h3>
        {activity.length ? (
          <ul className="max-h-40 space-y-1 overflow-auto text-xs text-muted-foreground">
            {activity.slice(0, 12).map((a) => (
              <li key={a.id} className="flex justify-between gap-2 border-b border-border/60 py-1">
                <span>
                  {a.action} — {a.summary}
                </span>
                <span className="shrink-0">{new Date(a.createdAt).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">Activity will appear as you create and edit variants.</p>
        )}
      </section>
    </div>
  );
});
