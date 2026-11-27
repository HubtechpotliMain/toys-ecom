'use client';

import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { bookManualShipmentSchema, buildTrackingUrl, normalizeAwb, awbHintWarning, type BookManualShipmentInput, type ManualPartner } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@repo/ui/dialog';
import { newIdempotencyKey, type ManualShippingView } from '@/lib/api/manual-shipping';
import { CopyPanel } from './copy-panel';
import { fromLocalInput, lastPartner, quickTimes, rememberPartner, toLocalInput } from './manual-shipping-model';

type EnabledView = Extract<ManualShippingView, { enabled: true }>;

const formSchema = z.object({
  partnerKey: z.string().min(1, 'Choose the courier partner'),
  awb: z.string().transform(normalizeAwb).pipe(z.string().regex(/^[A-Z0-9-]{4,40}$/, 'AWB must be 4–40 letters, digits or hyphens')),
  trackingUrl: z.string().trim().max(500).refine((v) => !v || v.startsWith('https://'), 'Use an https:// link').optional(),
  bookedAt: z.string().min(1, 'When was it booked?'),
  expectedDeliveryOn: z.string().optional(),
  costPaid: z.string().regex(/^(\d+(\.\d{1,2})?)?$/, 'Up to 2 decimals').optional(),
  internalNote: z.string().max(1000).optional(),
  alreadyShipped: z.boolean(),
  shippedStatus: z.enum(['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY']),
  pickedUpAt: z.string().optional(),
  latestAt: z.string().optional(),
});
type FormValues = z.input<typeof formSchema>;

const STEPS = ['Items', 'Package', 'Partner & AWB', 'Review'] as const;

/** Builds the API body from the form, validated by the same zod schema the API mirrors. */
export function toBookingBody(v: z.output<typeof formSchema>, itemsVerified: boolean): { ok: true; body: BookManualShipmentInput } | { ok: false; message: string } {
  const bookedAt = fromLocalInput(v.bookedAt);
  if (!bookedAt) return { ok: false, message: 'Enter when it was booked.' };
  const initialEvents: NonNullable<BookManualShipmentInput['initialEvents']> = [];
  if (v.alreadyShipped) {
    const pickedUp = fromLocalInput(v.pickedUpAt ?? '') ?? bookedAt;
    initialEvents.push({ status: 'PICKED_UP', occurredAt: pickedUp });
    if (v.shippedStatus !== 'PICKED_UP') {
      const latest = fromLocalInput(v.latestAt ?? '') ?? new Date().toISOString();
      if (v.shippedStatus === 'OUT_FOR_DELIVERY') initialEvents.push({ status: 'IN_TRANSIT', occurredAt: pickedUp });
      initialEvents.push({ status: v.shippedStatus, occurredAt: latest });
    }
  }
  const candidate = {
    partnerKey: v.partnerKey,
    awb: v.awb,
    ...(v.trackingUrl ? { trackingUrl: v.trackingUrl } : {}),
    bookedAt,
    ...(v.expectedDeliveryOn ? { expectedDeliveryOn: v.expectedDeliveryOn } : {}),
    ...(v.costPaid ? { costPaid: Number(v.costPaid) } : {}),
    ...(v.internalNote?.trim() ? { internalNote: v.internalNote.trim() } : {}),
    itemsVerified,
    ...(initialEvents.length ? { initialEvents } : {}),
  };
  const parsed = bookManualShipmentSchema.safeParse(candidate);
  return parsed.success ? { ok: true, body: parsed.data } : { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };
}

export function PackAndBookDialog({
  open,
  onOpenChange,
  view,
  orderStatus,
  items,
  packageText,
  pending,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  view: EnabledView;
  orderStatus: string;
  items: Array<{ id: string; productName: string; quantity: number }>;
  packageText: string | null;
  pending: boolean;
  onSubmit: (body: BookManualShipmentInput, key: string) => Promise<unknown>;
}) {
  const needsItems = orderStatus === 'confirmed' || orderStatus === 'processing';
  const first = needsItems ? 0 : packageText ? 2 : 1;
  const [step, setStep] = useState(first);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  // One key per opening of the dialog: every retry of this booking reuses it.
  const [requestKey, setRequestKey] = useState(newIdempotencyKey);

  const partners = view.partners;
  const remembered = typeof window === 'undefined' ? null : lastPartner(window.localStorage);
  const defaultPartner = partners.find((p) => p.key === remembered)?.key ?? partners[0]?.key ?? '';
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { partnerKey: defaultPartner, awb: '', trackingUrl: '', bookedAt: toLocalInput(new Date().toISOString()), alreadyShipped: false, shippedStatus: 'IN_TRANSIT', costPaid: '', internalNote: '', expectedDeliveryOn: '' },
  });

  useEffect(() => {
    if (open) {
      setStep(first);
      setChecked({});
      setError(null);
      setRequestKey(newIdempotencyKey());
      form.reset({ ...form.getValues(), awb: '', trackingUrl: '', bookedAt: toLocalInput(new Date().toISOString()), alreadyShipped: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the dialog opens
  }, [open]);

  const partnerKey = form.watch('partnerKey');
  const awb = normalizeAwb(form.watch('awb') ?? '');
  const partner: ManualPartner | undefined = partners.find((p) => p.key === partnerKey);
  const templateUrl = partner ? buildTrackingUrl(partner.trackingUrlTemplate, awb) : null;
  const hint = partner && awb.length >= 4 ? awbHintWarning(awb, partner.awbHint) : null;
  const allChecked = items.every((i) => checked[i.id]);
  const alreadyShipped = form.watch('alreadyShipped');
  const shippedStatus = form.watch('shippedStatus');

  const goReview = form.handleSubmit(() => {
    setError(null);
    setStep(3);
  });

  const save = form.handleSubmit(async (raw) => {
    const values = formSchema.parse(raw);
    const built = toBookingBody({ ...values, trackingUrl: values.trackingUrl || templateUrl || '' }, needsItems ? allChecked : false);
    if (!built.ok) {
      setError(built.message);
      return;
    }
    rememberPartner(window.localStorage, values.partnerKey);
    try {
      await onSubmit(built.body, requestKey);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed.');
    }
  });

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (step === 3) void save();
      else if (step === 2) void goReview();
    }
  };

  const steps = useMemo(() => STEPS.map((label, i) => ({ label, skipped: (i === 0 && !needsItems) || (i === 1 && Boolean(packageText) && !needsItems) })), [needsItems, packageText]);
  const field = 'mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-[14px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
  const err = form.formState.errors;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto" onKeyDown={onKeyDown}>
        <DialogHeader>
          <DialogTitle>Pack &amp; book</DialogTitle>
          <DialogDescription>Book the parcel on the partner’s panel, then record it here. Ctrl/⌘ + Enter continues.</DialogDescription>
        </DialogHeader>
        <ol className="flex flex-wrap gap-2 text-[12px]" aria-label="Steps">
          {steps.map((s, i) => (
            <li key={s.label} aria-current={i === step ? 'step' : undefined} className={`rounded-full px-2.5 py-1 ${i === step ? 'bg-primary text-primary-foreground' : s.skipped ? 'bg-muted text-muted-foreground line-through' : i < step ? 'bg-emerald-100 text-emerald-900' : 'bg-muted'}`}>
              {i + 1}. {s.label}
            </li>
          ))}
        </ol>

        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-3">
            {step === 0 ? (
              <fieldset className="space-y-2">
                <legend className="text-[13px] font-semibold">Check every item into the parcel</legend>
                {items.map((i) => (
                  <label key={i.id} className="flex min-h-[44px] items-center gap-3 rounded-lg border px-3">
                    <input type="checkbox" className="h-5 w-5" checked={Boolean(checked[i.id])} onChange={(e) => setChecked((c) => ({ ...c, [i.id]: e.target.checked }))} />
                    <span className="flex-1 text-[13px]">{i.productName}</span>
                    <span className="text-[13px] font-semibold">× {i.quantity}</span>
                  </label>
                ))}
                <p className="text-[12px] text-muted-foreground">This runs the same packing checks as the packing bench.</p>
              </fieldset>
            ) : null}

            {step === 1 ? (
              <div className="space-y-2 text-[13px]">
                <p className="font-semibold">Package</p>
                <p>{packageText ?? 'No measured package yet. You can still book; add weight and size in the Package card for the partner panel.'}</p>
              </div>
            ) : null}

            {step === 2 ? (
              <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void goReview(); }} noValidate>
                <label className="block text-[13px] font-medium">
                  Courier partner
                  <select className={field} {...form.register('partnerKey')}>
                    {partners.map((p) => (
                      <option key={p.key} value={p.key}>{p.displayName}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-[13px] font-medium">
                  AWB / tracking number
                  <input className={`${field} font-mono uppercase`} autoFocus autoComplete="off" inputMode="text" spellCheck={false} aria-invalid={Boolean(err.awb)} {...form.register('awb')} />
                  {err.awb ? <span role="alert" className="mt-1 block text-[12px] text-destructive">{err.awb.message}</span> : null}
                  {hint ? <span className="mt-1 block text-[12px] text-amber-700">{hint}</span> : null}
                </label>
                <label className="block text-[13px] font-medium">
                  Tracking link {templateUrl ? <span className="font-normal text-muted-foreground">(from the partner template)</span> : <span className="font-normal text-muted-foreground">(paste from the panel, optional)</span>}
                  <input className={field} type="url" placeholder={templateUrl ?? 'https://'} {...form.register('trackingUrl')} />
                  {err.trackingUrl ? <span role="alert" className="mt-1 block text-[12px] text-destructive">{err.trackingUrl.message}</span> : null}
                </label>
                <div>
                  <label className="block text-[13px] font-medium">
                    Booked at
                    <input className={field} type="datetime-local" {...form.register('bookedAt')} />
                  </label>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {quickTimes(new Date()).map((c) => (
                      <button key={c.label} type="button" className="min-h-[36px] rounded-full border px-3 text-[12px] hover:bg-accent" onClick={() => form.setValue('bookedAt', toLocalInput(c.iso))}>
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-[13px] font-medium">
                    Expected delivery (optional)
                    <input className={field} type="date" {...form.register('expectedDeliveryOn')} />
                  </label>
                  <label className="block text-[13px] font-medium">
                    Cost paid ₹ (internal)
                    <input className={field} inputMode="decimal" {...form.register('costPaid')} />
                  </label>
                </div>
                <label className="block text-[13px] font-medium">
                  Internal note (staff only)
                  <textarea className={`${field} h-20 py-2`} {...form.register('internalNote')} />
                </label>
                <label className="flex min-h-[44px] items-center gap-3 text-[13px] font-medium">
                  <input type="checkbox" className="h-5 w-5" {...form.register('alreadyShipped')} />
                  Already shipped? Record where the parcel is now
                </label>
                {alreadyShipped ? (
                  <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-3">
                    <label className="block text-[13px] font-medium">
                      Now
                      <select className={field} {...form.register('shippedStatus')}>
                        <option value="PICKED_UP">Picked up</option>
                        <option value="IN_TRANSIT">In transit</option>
                        <option value="OUT_FOR_DELIVERY">Out for delivery</option>
                      </select>
                    </label>
                    <label className="block text-[13px] font-medium">
                      Picked up at
                      <input className={field} type="datetime-local" {...form.register('pickedUpAt')} />
                    </label>
                    {shippedStatus !== 'PICKED_UP' ? (
                      <label className="block text-[13px] font-medium">
                        Latest update at
                        <input className={field} type="datetime-local" {...form.register('latestAt')} />
                      </label>
                    ) : null}
                  </div>
                ) : null}
                <button type="submit" className="sr-only">Continue</button>
              </form>
            ) : null}

            {step === 3 ? (
              <dl className="grid grid-cols-[140px_1fr] gap-y-1.5 text-[13px]">
                <dt className="text-muted-foreground">Partner</dt><dd>{partner?.displayName}</dd>
                <dt className="text-muted-foreground">AWB</dt><dd className="font-mono">{awb}</dd>
                <dt className="text-muted-foreground">Tracking link</dt><dd className="break-all">{form.getValues('trackingUrl') || templateUrl || 'None — the customer sees the AWB'}</dd>
                <dt className="text-muted-foreground">Booked at</dt><dd>{form.getValues('bookedAt')}</dd>
                {alreadyShipped ? (<><dt className="text-muted-foreground">Then</dt><dd>{shippedStatus.replace(/_/g, ' ').toLowerCase()}</dd></>) : null}
              </dl>
            ) : null}
            {error ? <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-[13px] text-destructive">{error}</p> : null}
          </div>
          <CopyPanel copy={view.copy} panelUrl={partner?.panelUrl} partnerName={partner?.displayName} packageText={packageText} />
        </div>

        <DialogFooter className="gap-2">
          {step > first ? <Button variant="outline" onClick={() => setStep(step === 2 && !needsItems && packageText ? first : step - 1)} disabled={pending}>Back</Button> : null}
          {step === 0 ? <Button onClick={() => setStep(packageText ? 2 : 1)} disabled={!allChecked}>All items are in the parcel</Button> : null}
          {step === 1 ? <Button onClick={() => setStep(2)}>Continue</Button> : null}
          {step === 2 ? <Button onClick={() => void goReview()}>Review</Button> : null}
          {step === 3 ? <Button onClick={() => void save()} loading={pending} disabled={pending}>Save booking</Button> : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
