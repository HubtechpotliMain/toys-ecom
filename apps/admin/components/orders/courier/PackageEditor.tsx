'use client';

import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, Calculator, Lock, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { ApiError, getQueryErrorMessage } from '@/lib/api-client';
import { courierApi, type PackageDraft, type PackageState, type PackageType, type ProviderStatus } from '@/lib/api/courier';
import {
  convertLength,
  convertWeight,
  draftFromGrams,
  emptyDraft,
  liveWarnings,
  normalizeDraft,
  validateDraft,
  volumetric,
  type LiveWarning,
} from './package-math';

const MAX_PACKAGES = 5;
const inputClass = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm aria-[invalid=true]:border-red-500';
const SOURCE_LABEL: Record<string, string> = {
  ADMIN_PACKAGE: 'Entered here',
  MEASURED_PACKING: 'Measured at packing',
  ORDER_OVERRIDE: 'Recorded on the shipment',
  VARIANT_DEFAULT: 'Catalogue estimate — not measured',
};
const TYPE_LABEL: Record<PackageType, string> = { BOX: 'Box', POLY_MAILER: 'Poly mailer', ENVELOPE: 'Envelope', TUBE: 'Tube', OTHER: 'Other' };

function initialDrafts(state: PackageState): PackageDraft[] {
  if (state.saved?.packages.length) return state.saved.packages.map((p) => draftFromGrams(p));
  if (state.suggestion) return [draftFromGrams(state.suggestion)];
  return [emptyDraft()];
}

/**
 * The final packed parcel(s), with the safeguards that stop a typo becoming a
 * courier charge: unit toggles that preserve the size, live validation, a
 * volumetric preview per courier, sanity warnings that must be acknowledged,
 * and a required reason when correcting something already recorded.
 */
export function PackageEditor({
  orderId,
  state,
  providers,
  canEdit,
  onSaved,
  onCancelBooking,
}: {
  orderId: string;
  state: PackageState;
  providers: ProviderStatus[];
  canEdit: boolean;
  onSaved: () => void;
  onCancelBooking?: () => void;
}) {
  const hasSaved = Boolean(state.saved);
  const [editing, setEditing] = useState(!hasSaved);
  const [drafts, setDrafts] = useState<PackageDraft[]>(() => initialDrafts(state));
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [serverWarnings, setServerWarnings] = useState<LiveWarning[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showMore, setShowMore] = useState<Record<number, boolean>>({});

  const catalogueGrams = state.catalogueEstimate.weightGrams;
  const errors = drafts.map(validateDraft);
  const allValid = errors.every((e) => Object.keys(e).length === 0);
  const warnings = useMemo(() => {
    const live = drafts.flatMap((d) => liveWarnings(d, catalogueGrams));
    const merged = new Map<string, LiveWarning>();
    for (const w of [...live, ...serverWarnings]) merged.set(w.code, w);
    return [...merged.values()];
  }, [drafts, catalogueGrams, serverWarnings]);
  const needsReason = hasSaved;
  const reasonOk = !needsReason || reason.trim().length >= 3;
  const needsConfirm = warnings.length > 0;
  const canSave = allValid && reasonOk && (!needsConfirm || confirmed);

  const save = useMutation({
    mutationFn: () =>
      courierApi.savePackage(orderId, {
        packages: drafts.map((d) => ({ ...d, declaredValue: d.declaredValue === '' ? null : d.declaredValue })),
        reason: reason.trim() || undefined,
        acknowledgedWarnings: confirmed ? warnings.map((w) => w.code) : [],
      }),
    onSuccess: () => {
      setEditing(false);
      setReason('');
      setConfirmed(false);
      setServerWarnings([]);
      setError(null);
      onSaved();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'PACKAGE_WARNINGS_UNACKNOWLEDGED') {
        setServerWarnings(((err.meta?.['warnings'] as LiveWarning[] | undefined) ?? []));
        setConfirmed(false);
        setError('Please double-check the highlighted measurements, tick the confirmation, then save again.');
        return;
      }
      setError(getQueryErrorMessage(err));
    },
  });

  const patch = (i: number, p: Partial<PackageDraft>) => {
    setDrafts((prev) => prev.map((d, j) => (j === i ? { ...d, ...p } : d)));
    setConfirmed(false);
  };

  const applyTemplate = (i: number, templateId: string) => {
    const t = state.templates.find((x) => x.id === templateId);
    if (!t) return;
    setDrafts((prev) =>
      prev.map((d, j) => {
        if (j !== i) return d;
        const suggestedKg = Math.round(((catalogueGrams + t.tareGrams) / 1000) * 1000) / 1000;
        return {
          ...d,
          length: String(Number(t.lengthCm)),
          width: String(Number(t.widthCm)),
          height: String(Number(t.heightCm)),
          dimensionUnit: 'cm',
          packageType: t.packageType,
          material: t.material ?? '',
          // Only suggest a weight when none was typed — never overwrite a measured one.
          ...(String(d.weight).trim() === '' && catalogueGrams > 0 ? { weight: String(suggestedKg), weightUnit: 'kg' as const } : {}),
        };
      }),
    );
    setConfirmed(false);
  };

  const openEditor = () => {
    setDrafts(initialDrafts(state));
    setReason('');
    setConfirmed(false);
    setServerWarnings([]);
    setError(null);
    setEditing(true);
  };

  // ── Locked: a live booking holds the old measurements ───────────────────────
  if (state.locked) {
    return (
      <div className="space-y-3">
        <PackageSummary state={state} />
        <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-50">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div className="space-y-2">
            <p>{state.locked.message}</p>
            {state.locked.cancellable && onCancelBooking && canEdit ? (
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onCancelBooking}>
                Cancel booking to correct the package
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  if (!editing && hasSaved) {
    return (
      <div className="space-y-3">
        <PackageSummary state={state} />
        <PolicyPreview drafts={state.saved!.packages.map((p) => draftFromGrams(p))} providers={providers} />
        {canEdit ? (
          <Button size="sm" variant="outline" onClick={openEditor}>
            <Pencil className="mr-1 h-3.5 w-3.5" aria-hidden /> Correct package
          </Button>
        ) : null}
        <Revisions state={state} />
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSave && !save.isPending) save.mutate();
      }}
      aria-label="Packed parcel details"
    >
      {!hasSaved ? (
        <div className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
          {state.suggestion ? (
            <>
              Pre-filled from <strong>{SOURCE_LABEL[state.suggestion.source] ?? state.suggestion.source}</strong>. These are the
              product&apos;s figures, not necessarily the box you packed — measure the real parcel and correct anything that differs.
            </>
          ) : (
            <>The catalogue has no weight or size for these items. Weigh and measure the packed parcel and enter it below.</>
          )}
        </div>
      ) : null}

      {drafts.map((d, i) => (
        <fieldset key={i} className="space-y-3 rounded-lg border border-black/[0.08] p-3">
          <legend className="flex items-center gap-2 px-1 text-xs font-semibold text-muted-foreground">
            <Package className="h-3.5 w-3.5" aria-hidden /> {drafts.length > 1 ? `Package ${i + 1}` : 'Packed parcel'}
          </legend>

          {state.templates.length ? (
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Box preset</span>
              <select
                className={inputClass}
                value=""
                onChange={(e) => applyTemplate(i, e.target.value)}
                aria-label={`Apply a box preset to package ${i + 1}`}
              >
                <option value="">Choose a saved box size…</option>
                {state.templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} — {Number(t.lengthCm)}×{Number(t.widthCm)}×{Number(t.heightCm)} cm
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field
              id={`pkg-${i}-weight`}
              label="Weight"
              value={String(d.weight)}
              error={errors[i]?.weight}
              unit={d.weightUnit}
              units={['kg', 'g']}
              onUnit={(u) => patch(i, { weightUnit: u as 'kg' | 'g', weight: convertWeight(String(d.weight), d.weightUnit, u as 'kg' | 'g') })}
              onChange={(v) => patch(i, { weight: v })}
              autoFocus={i === 0}
            />
            <Field id={`pkg-${i}-length`} label="Length" value={String(d.length)} error={errors[i]?.length} onChange={(v) => patch(i, { length: v })} />
            <Field id={`pkg-${i}-width`} label="Width" value={String(d.width)} error={errors[i]?.width} onChange={(v) => patch(i, { width: v })} />
            <Field id={`pkg-${i}-height`} label="Height" value={String(d.height)} error={errors[i]?.height} onChange={(v) => patch(i, { height: v })} />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">Sizes in</span>
            <UnitToggle
              value={d.dimensionUnit}
              options={['cm', 'in']}
              label="Dimension unit"
              onChange={(u) =>
                patch(i, {
                  dimensionUnit: u as 'cm' | 'in',
                  length: convertLength(String(d.length), d.dimensionUnit, u as 'cm' | 'in'),
                  width: convertLength(String(d.width), d.dimensionUnit, u as 'cm' | 'in'),
                  height: convertLength(String(d.height), d.dimensionUnit, u as 'cm' | 'in'),
                })
              }
            />
            <button type="button" className="ml-auto text-primary underline-offset-2 hover:underline" onClick={() => setShowMore((s) => ({ ...s, [i]: !s[i] }))}>
              {showMore[i] ? 'Hide handling details' : 'Handling details'}
            </button>
            {drafts.length > 1 ? (
              <button type="button" className="inline-flex items-center gap-1 text-red-700 hover:underline dark:text-red-300" onClick={() => setDrafts((p) => p.filter((_, j) => j !== i))}>
                <Trash2 className="h-3 w-3" aria-hidden /> Remove
              </button>
            ) : null}
          </div>

          {showMore[i] ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Package type</span>
                <select className={inputClass} value={d.packageType ?? 'BOX'} onChange={(e) => patch(i, { packageType: e.target.value as PackageType })}>
                  {(Object.keys(TYPE_LABEL) as PackageType[]).map((t) => (
                    <option key={t} value={t}>{TYPE_LABEL[t]}</option>
                  ))}
                </select>
              </label>
              <TextField label="Packaging material" value={d.material ?? ''} onChange={(v) => patch(i, { material: v })} max={80} />
              <TextField label="Declared value (₹)" value={String(d.declaredValue ?? '')} onChange={(v) => patch(i, { declaredValue: v })} inputMode="decimal" />
              <TextField label="Contents" value={d.contents ?? ''} onChange={(v) => patch(i, { contents: v })} max={200} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={Boolean(d.fragile)} onChange={(e) => patch(i, { fragile: e.target.checked })} /> Fragile — handle with care
              </label>
              <TextField label="Special handling" value={d.instructions ?? ''} onChange={(v) => patch(i, { instructions: v })} max={300} />
            </div>
          ) : null}
        </fieldset>
      ))}

      {drafts.length < MAX_PACKAGES ? (
        <Button type="button" size="sm" variant="ghost" onClick={() => setDrafts((p) => [...p, emptyDraft()])}>
          <Plus className="mr-1 h-3.5 w-3.5" aria-hidden /> Add another package
        </Button>
      ) : null}
      {drafts.length > 1 ? (
        <p className="text-xs text-muted-foreground">
          Amazon Shipping and Shiprocket each take one package per shipment, so a multi-package order can be saved but not quoted until it is split.
        </p>
      ) : null}

      <PolicyPreview drafts={drafts} providers={providers} />

      <div className="rounded-md border border-black/[0.06] px-3 py-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Catalogue reference (not used as the parcel): </span>
        {catalogueGrams > 0 ? `${catalogueGrams} g of items` : 'no item weight'}
        {state.catalogueEstimate.lengthCm > 0
          ? `, product dimensions ≈ ${state.catalogueEstimate.lengthCm}×${state.catalogueEstimate.widthCm}×${state.catalogueEstimate.heightCm} cm`
          : ''}
        .
      </div>

      {warnings.length ? (
        <div role="alert" className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-50">
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4" aria-hidden /> Check these before saving
          </p>
          <ul className="list-disc space-y-1 pl-5">
            {warnings.map((w) => (
              <li key={w.code}>{w.message}</li>
            ))}
          </ul>
          <label className="flex items-start gap-2 font-medium">
            <input type="checkbox" className="mt-0.5" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            I have re-checked the scale and tape measure — these numbers are correct.
          </label>
        </div>
      ) : null}

      {needsReason ? (
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Why is it being corrected?</span>
          <input className={inputClass} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Re-weighed on the scale — first entry was wrong" />
          <span className="block text-xs text-muted-foreground">Kept with the before/after values and your name in the order history.</span>
        </label>
      ) : null}

      {error ? (
        <div role="alert" className="flex items-start gap-2 text-sm text-red-700 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!canSave || save.isPending}>
          {save.isPending ? 'Saving…' : hasSaved ? 'Save correction' : 'Save package'}
        </Button>
        {hasSaved ? (
          <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={save.isPending}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function PackageSummary({ state }: { state: PackageState }) {
  const saved = state.saved;
  if (!saved) return <p className="text-sm text-muted-foreground">No package saved yet.</p>;
  return (
    <div className="space-y-2">
      {saved.packages.map((p, i) => (
        <dl key={i} className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-muted-foreground">Weight</dt>
            <dd className="font-semibold tabular-nums">{(p.weightGrams / 1000).toFixed(3)} kg</dd>
          </div>
          <div className="col-span-1 sm:col-span-2">
            <dt className="text-xs text-muted-foreground">Dimensions</dt>
            <dd className="font-semibold tabular-nums">{p.lengthCm} × {p.widthCm} × {p.heightCm} cm</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Type</dt>
            <dd>{TYPE_LABEL[p.packageType]}{p.fragile ? <Badge variant="warning" className="ml-1.5">Fragile</Badge> : null}</dd>
          </div>
        </dl>
      ))}
      <p className="text-xs text-muted-foreground">Revision {saved.revision} · saved {new Date(saved.updatedAt).toLocaleString()}</p>
    </div>
  );
}

function PolicyPreview({ drafts, providers }: { drafts: PackageDraft[]; providers: ProviderStatus[] }) {
  const rows = drafts.map((d) => normalizeDraft(d));
  if (rows.some((r) => r === null) || rows.length === 0) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Calculator className="h-3.5 w-3.5" aria-hidden /> Enter weight and all three sizes to see the chargeable weight.
      </p>
    );
  }
  const valid = rows as NonNullable<(typeof rows)[number]>[];
  const policies = providers.length ? providers : [];
  return (
    <div className="space-y-1.5 rounded-md bg-muted px-3 py-2 text-xs" aria-live="polite">
      <p className="flex items-center gap-1.5 font-semibold">
        <Calculator className="h-3.5 w-3.5" aria-hidden /> How each courier will weigh this
      </p>
      {policies.map((p) => {
        const parts = valid.map((n) => volumetric(n, p.weightPolicy.volumetricDivisor, p.weightPolicy.slabKg));
        const actual = parts.reduce((s, x) => s + x.actualKg, 0);
        const vol = parts.reduce((s, x) => s + x.volumetricKg, 0);
        const billable = Math.max(actual, vol);
        const slab = p.weightPolicy.slabKg;
        const charge = Math.max(slab, Math.ceil(billable / slab - 1e-9) * slab);
        return (
          <p key={p.provider}>
            <span className="font-medium">{p.displayName}</span>: actual {actual.toFixed(3)} kg · volumetric {vol.toFixed(3)} kg (L×W×H ÷ {p.weightPolicy.volumetricDivisor}) →{' '}
            <span className="font-semibold">bills {charge.toFixed(1)} kg</span> ({vol > actual ? 'volumetric' : 'actual'})
            {p.weightPolicy.verified ? '' : <span className="text-amber-700 dark:text-amber-300"> · divisor assumed</span>}
          </p>
        );
      })}
      <p className="text-muted-foreground">An estimate — the courier&apos;s own quote, shown when you compare rates, is final.</p>
    </div>
  );
}

function Revisions({ state }: { state: PackageState }) {
  if (state.revisions.length < 2) return null;
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-muted-foreground">Edit history ({state.revisions.length})</summary>
      <ul className="mt-1.5 space-y-1">
        {state.revisions.map((r) => (
          <li key={r.id} className="text-muted-foreground">
            Rev {r.revision} · {new Date(r.createdAt).toLocaleString()}
            {r.before?.[0] ? ` · ${r.before[0].weightGrams} g ${r.before[0].lengthCm}×${r.before[0].widthCm}×${r.before[0].heightCm} →` : ' ·'}{' '}
            {r.after[0] ? `${r.after[0].weightGrams} g ${r.after[0].lengthCm}×${r.after[0].widthCm}×${r.after[0].heightCm}` : ''}
            {r.reason ? ` — ${r.reason}` : ''}
          </li>
        ))}
      </ul>
    </details>
  );
}

function UnitToggle({ value, options, onChange, label }: { value: string; options: string[]; onChange: (v: string) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex overflow-hidden rounded-md border border-input">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={value === o}
          onClick={() => onChange(o)}
          className={`px-2.5 py-1 text-xs font-medium ${value === o ? 'bg-primary text-primary-foreground' : 'bg-background hover:bg-muted'}`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function Field({
  id, label, value, error, onChange, unit, units, onUnit, autoFocus,
}: {
  id: string; label: string; value: string; error?: string; onChange: (v: string) => void;
  unit?: string; units?: string[]; onUnit?: (u: string) => void; autoFocus?: boolean;
}) {
  return (
    <div className="space-y-1 text-sm">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="font-medium">{label}</label>
        {units && onUnit && unit ? <UnitToggle value={unit} options={units} onChange={onUnit} label={`${label} unit`} /> : null}
      </div>
      <input
        id={id}
        className={inputClass}
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-err` : undefined}
      />
      {error ? <span id={`${id}-err`} className="block text-xs text-red-700 dark:text-red-300">{error}</span> : null}
    </div>
  );
}

function TextField({ label, value, onChange, max, inputMode }: { label: string; value: string; onChange: (v: string) => void; max?: number; inputMode?: 'decimal' }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="font-medium">{label}</span>
      <input className={inputClass} value={value} maxLength={max} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
