'use client';

import { useState } from 'react';
import { AlertTriangle, ExternalLink, Lock, Pencil } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@repo/ui/dialog';
import { getQueryErrorMessage } from '@/lib/api-client';
import {
  PACKAGE_LIMITS,
  estimateChargeable,
  kgToGrams,
  validatePackageInput,
  type PackageField,
  type PackageInput,
} from './package-weight';
import type { ShipmentReadiness } from './ShippingReadinessPanel';

export interface PackageCardReadiness extends ShipmentReadiness {
  chargeable?: { actualKg: number; volumetricKg: number; chargeableKg: number; basis: 'actual' | 'volumetric'; divisor: number } | null;
  /** True once Shiprocket holds (or is creating) a booking — the package can no longer change here. */
  packageLocked?: boolean;
  awbCode?: string | null;
}

export interface PackageSave {
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  reason?: string;
}

const SOURCE: Record<string, string> = {
  MEASURED_PACKING: 'Measured at packing',
  ORDER_OVERRIDE: 'Recorded on this shipment',
  VARIANT_DEFAULT: 'Catalogue estimate (not measured)',
};

const inputClass = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

const FIELD_META: Array<{ key: PackageField; label: string; unit: string }> = [
  { key: 'weightKg', label: 'Packed weight', unit: 'kg' },
  { key: 'lengthCm', label: 'Length', unit: 'cm' },
  { key: 'widthCm', label: 'Width', unit: 'cm' },
  { key: 'heightCm', label: 'Height', unit: 'cm' },
];

/**
 * Package & shipment card. The measured parcel (what was actually packed) is
 * shown apart from catalogue estimates, with the chargeable-weight estimate.
 * Correcting it needs a reason and is recorded with before/after values; once a
 * courier booking exists the editor is replaced by an explanation, because
 * changing only our copy would leave the carrier booking wrong.
 */
export function OrderPackageCard({
  readiness,
  canEdit,
  saving,
  onSave,
  shipment,
}: {
  readiness: PackageCardReadiness | undefined;
  canEdit: boolean;
  saving: boolean;
  onSave: (pkg: PackageSave) => Promise<unknown>;
  shipment?: { courierName?: string | null; awbCode?: string | null; labelUrl?: string | null; trackingUrl?: string | null } | null;
}) {
  const pkg = readiness?.package ?? null;
  const measured = pkg?.source === 'MEASURED_PACKING' || pkg?.source === 'ORDER_OVERRIDE';
  const locked = Boolean(readiness?.packageLocked);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<PackageInput>({ weightKg: '', lengthCm: '', widthCm: '', heightCm: '' });
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const openEditor = () => {
    setForm({
      weightKg: pkg ? String(pkg.weightGrams / 1000) : '',
      lengthCm: pkg ? String(pkg.lengthCm) : '',
      widthCm: pkg ? String(pkg.widthCm) : '',
      heightCm: pkg ? String(pkg.heightCm) : '',
    });
    setReason('');
    setError(null);
    setOpen(true);
  };

  const errors = validatePackageInput(form);
  const valid = Object.keys(errors).length === 0;
  // A reason is mandatory when correcting a package that was already measured.
  const reasonOk = !measured || reason.trim().length >= 3;
  const estimate = valid ? estimateChargeable(form) : null;

  const submit = async () => {
    setError(null);
    try {
      await onSave({
        weightGrams: kgToGrams(form.weightKg),
        lengthCm: Number(form.lengthCm),
        widthCm: Number(form.widthCm),
        heightCm: Number(form.heightCm),
        reason: reason.trim() || undefined,
      });
      setOpen(false);
    } catch (err) {
      setError(getQueryErrorMessage(err));
    }
  };

  return (
    <Card id="package">
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
        <CardTitle className="text-lg">Package &amp; shipment</CardTitle>
        {canEdit && !locked ? (
          <Button size="sm" variant="outline" onClick={openEditor} disabled={!readiness}>
            <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden />
            Edit package
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!readiness ? (
          <p className="text-muted-foreground">Loading package details…</p>
        ) : pkg ? (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
            <div>
              <dt className="text-xs text-muted-foreground">Weight</dt>
              <dd className="font-semibold tabular-nums">{(pkg.weightGrams / 1000).toFixed(3)} kg</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Dimensions</dt>
              <dd className="font-semibold tabular-nums">
                {pkg.lengthCm} × {pkg.widthCm} × {pkg.heightCm} cm
              </dd>
            </div>
            {readiness.chargeable ? (
              <>
                <div>
                  <dt className="text-xs text-muted-foreground">Volumetric (÷{readiness.chargeable.divisor})</dt>
                  <dd className="tabular-nums">{readiness.chargeable.volumetricKg.toFixed(3)} kg</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Chargeable (est.)</dt>
                  <dd className="font-semibold tabular-nums">
                    {readiness.chargeable.chargeableKg.toFixed(1)} kg
                    <span className="ml-1 text-xs font-normal text-muted-foreground">({readiness.chargeable.basis})</span>
                  </dd>
                </div>
              </>
            ) : null}
            <div className="col-span-2 text-xs text-muted-foreground">
              Source: {SOURCE[pkg.source] ?? pkg.source}
              {pkg.source === 'VARIANT_DEFAULT' ? ' — measure the parcel at packing to replace it.' : ''}
            </div>
          </dl>
        ) : (
          <p className="text-muted-foreground">No package recorded yet. It is measured during packing.</p>
        )}

        {locked ? (
          <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-50">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <p>
              A courier booking exists{readiness?.awbCode ? ` (AWB ${readiness.awbCode})` : ''}, so the package is locked here — the courier
              bills and collects against the measurements it was given. To correct it, cancel the booking in the Shiprocket
              dashboard, then re-measure and book again. This system cannot amend or cancel a Shiprocket order.
            </p>
          </div>
        ) : null}

        {shipment?.awbCode || shipment?.courierName ? (
          <div className="space-y-1 border-t pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Courier</p>
            <p>
              {shipment.courierName ?? 'Courier pending'}
              {shipment.awbCode ? <span className="ml-2 font-mono text-xs">AWB {shipment.awbCode}</span> : null}
            </p>
            <div className="flex flex-wrap gap-3 text-xs">
              {shipment.labelUrl ? (
                <a href={shipment.labelUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline">
                  Shipping label <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
              ) : null}
              {shipment.trackingUrl ? (
                <a href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline">
                  Track shipment <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
              ) : null}
            </div>
          </div>
        ) : null}
      </CardContent>

      <Dialog open={open} onOpenChange={(o) => !saving && setOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{measured ? 'Correct package details' : 'Record package details'}</DialogTitle>
            <DialogDescription>
              Enter what was actually packed. Weight is in kilograms and dimensions in centimetres.
              {measured ? ' The previous values, new values, your name and the reason are kept in the order history.' : ''}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid && reasonOk) void submit();
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              {FIELD_META.map((f) => (
                <label key={f.key} className="block space-y-1 text-sm">
                  <span className="font-medium">
                    {f.label} ({f.unit})
                  </span>
                  <input
                    className={inputClass}
                    inputMode="decimal"
                    value={form[f.key]}
                    onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    aria-invalid={Boolean(errors[f.key])}
                    aria-describedby={errors[f.key] ? `pkg-${f.key}-err` : undefined}
                  />
                  {errors[f.key] ? (
                    <span id={`pkg-${f.key}-err`} className="block text-xs text-red-700 dark:text-red-300">
                      {errors[f.key]}
                    </span>
                  ) : (
                    <span className="block text-xs text-muted-foreground">max {PACKAGE_LIMITS[f.key].max}</span>
                  )}
                </label>
              ))}
            </div>
            {estimate ? (
              <p className="rounded-md bg-muted px-3 py-2 text-xs" aria-live="polite">
                Volumetric {estimate.volumetricKg.toFixed(3)} kg vs actual {estimate.actualKg.toFixed(3)} kg →{' '}
                <span className="font-semibold">chargeable ≈ {estimate.chargeableKg.toFixed(1)} kg</span> ({estimate.basis}). The
                courier&apos;s booking quote is final.
              </p>
            ) : null}
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Reason for correction{measured ? '' : ' (optional)'}</span>
              <input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
            </label>
            {error ? (
              <div role="alert" className="flex items-start gap-2 text-sm text-red-700 dark:text-red-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{error}</span>
              </div>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={!valid || !reasonOk || saving}>
                Save package
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
