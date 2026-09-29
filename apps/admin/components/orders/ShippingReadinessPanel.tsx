'use client';

import { useState } from 'react';
import { AlertTriangle, Check, Package, Pencil } from 'lucide-react';
import { Button } from '@repo/ui/button';

export type PackageSource = 'MEASURED_PACKING' | 'ORDER_OVERRIDE' | 'VARIANT_DEFAULT';

export interface ShipmentReadiness {
  ready: boolean;
  package: {
    weightGrams: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
    source: PackageSource;
  } | null;
  missing: { weight: boolean; length: boolean; width: boolean; height: boolean };
  variantsMissingWeight: string[];
  variantsMissingDimensions: string[];
  estimatedFromVariants: { weightGrams: number; lengthCm: number; widthCm: number; heightCm: number };
  shipmentCreated: boolean;
}

const SOURCE_LABEL: Record<PackageSource, string> = {
  MEASURED_PACKING: 'Measured during packing',
  ORDER_OVERRIDE: 'Recorded on this shipment',
  VARIANT_DEFAULT: 'Product variant defaults',
};

interface Props {
  readiness: ShipmentReadiness;
  /** Resolves when the package has been saved and readiness refetched. */
  onSave: (pkg: { weightGrams: number; lengthCm: number; widthCm: number; heightCm: number }) => Promise<void>;
  /** Links to the product so variant defaults can be fixed for future orders. */
  onEditProductShipping?: () => void;
  disabled?: boolean;
}

interface FormState {
  weightGrams: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
}

const FIELDS = [
  { key: 'weightGrams', label: 'Weight', unit: 'g', max: 50_000 },
  { key: 'lengthCm', label: 'Length', unit: 'cm', max: 300 },
  { key: 'widthCm', label: 'Width', unit: 'cm', max: 300 },
  { key: 'heightCm', label: 'Height', unit: 'cm', max: 300 },
] as const;

/**
 * Shipping readiness for a single order, shown immediately above "Create
 * shipment".
 *
 * The important behaviour is the recovery path: when package data is missing
 * the admin fills it in here and the shipment unblocks, instead of being sent
 * to the product editor (which cannot help at all if the parcel differs from
 * the catalog, which it usually does once packaging is added). Field-level gaps
 * come from the API's structured `missing` map, never from parsing an error
 * message.
 */
export function ShippingReadinessPanel({ readiness, onSave, onEditProductShipping, disabled }: Props) {
  const prefill = readiness.package ?? readiness.estimatedFromVariants;
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [form, setForm] = useState<FormState>(() => ({
    weightGrams: prefill.weightGrams ? String(prefill.weightGrams) : '',
    lengthCm: prefill.lengthCm ? String(prefill.lengthCm) : '',
    widthCm: prefill.widthCm ? String(prefill.widthCm) : '',
    heightCm: prefill.heightCm ? String(prefill.heightCm) : '',
  }));

  function validate(): { weightGrams: number; lengthCm: number; widthCm: number; heightCm: number } | null {
    const found: string[] = [];
    const out: Record<string, number> = {};
    for (const f of FIELDS) {
      const raw = form[f.key];
      if (raw === '') {
        found.push(`${f.label} is required.`);
        continue;
      }
      const n = Number(raw);
      if (!Number.isFinite(n)) found.push(`${f.label} must be a number.`);
      else if (n <= 0) found.push(`${f.label} must be greater than 0.`);
      else if (n > f.max) found.push(`${f.label} must be at most ${f.max}${f.unit}.`);
      else out[f.key] = n;
    }
    setErrors(found);
    return found.length ? null : (out as never);
  }

  async function submit() {
    const valid = validate();
    if (!valid) return;
    setSaving(true);
    try {
      await onSave(valid);
      setEditing(false);
      setErrors([]);
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'Could not save the package details.']);
    } finally {
      setSaving(false);
    }
  }

  const showForm = editing || !readiness.ready;

  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-sm font-semibold">
          <Package className="h-4 w-4" aria-hidden />
          Shipping package
        </h4>
        {readiness.ready && !editing && !disabled ? (
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
            <Pencil className="mr-1 h-3 w-3" aria-hidden />
            Edit
          </Button>
        ) : null}
      </div>

      {readiness.ready && readiness.package && !editing ? (
        <>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
            <Measure label="Weight" value={`${(readiness.package.weightGrams / 1000).toFixed(3)} kg`} />
            <Measure label="Length" value={`${readiness.package.lengthCm} cm`} />
            <Measure label="Width" value={`${readiness.package.widthCm} cm`} />
            <Measure label="Height" value={`${readiness.package.heightCm} cm`} />
          </dl>
          <p className="mt-3 text-xs text-muted-foreground">
            Source: <span className="font-medium text-foreground">{SOURCE_LABEL[readiness.package.source]}</span>
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-emerald-600 dark:text-emerald-400">
            <Check className="h-4 w-4" aria-hidden />
            Package ready for shipment
          </p>
        </>
      ) : null}

      {!readiness.ready ? (
        <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40">
          <p className="flex items-center gap-1.5 font-medium text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4" aria-hidden />
            Shipping information incomplete
          </p>
          <ul className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-amber-900 sm:grid-cols-4 dark:text-amber-200">
            {FIELDS.map((f) => {
              const key = f.label.toLowerCase() as keyof ShipmentReadiness['missing'];
              return (
                <li key={f.key}>
                  {f.label}: {readiness.missing[key] ? 'Missing' : 'OK'}
                </li>
              );
            })}
          </ul>
          {readiness.variantsMissingWeight.length || readiness.variantsMissingDimensions.length ? (
            <div className="mt-3 border-t border-amber-300 pt-2 text-xs text-amber-900 dark:border-amber-800 dark:text-amber-200">
              <p className="font-medium">Product shipping information is incomplete</p>
              {readiness.variantsMissingWeight.length ? (
                <p className="mt-1">No weight: {readiness.variantsMissingWeight.join(', ')}</p>
              ) : null}
              {readiness.variantsMissingDimensions.length ? (
                <p>No dimensions: {readiness.variantsMissingDimensions.join(', ')}</p>
              ) : null}
              <p className="mt-1">
                You can still ship this order by measuring the packed parcel below. Fixing the variant
                defaults only affects future orders.
              </p>
              {onEditProductShipping ? (
                <button
                  type="button"
                  onClick={onEditProductShipping}
                  className="mt-1 font-medium underline underline-offset-2"
                >
                  Edit product shipping details
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {showForm && !disabled ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {FIELDS.map((f) => (
              <label key={f.key} className="block text-xs font-medium">
                <span className="text-muted-foreground">
                  {f.label} ({f.unit})
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={form[f.key]}
                  onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                  className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm"
                />
              </label>
            ))}
          </div>

          {errors.length ? (
            <ul className="space-y-0.5 text-xs text-destructive">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}

          <div className="flex gap-2">
            <Button size="sm" loading={saving} onClick={submit}>
              Save package details
            </Button>
            {editing && readiness.ready ? (
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Measure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
