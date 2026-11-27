'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ACTION_LABELS,
  CORRECTION_REASON_MIN,
  CUSTOMER_MESSAGE_MAX,
  DEFAULT_CUSTOMER_MESSAGES,
  NDR_REASONS,
  NDR_REASON_ADMIN_LABELS,
  recordManualEventSchema,
  requirementsFor,
  type ManualShipmentStatus,
  type RecordManualEventInput,
} from '@repo/types';
import { Button } from '@repo/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@repo/ui/dialog';
import { newIdempotencyKey } from '@/lib/api/manual-shipping';
import { fromLocalInput, quickTimes, toLocalInput } from './manual-shipping-model';

const ANNOUNCED = new Set<ManualShipmentStatus>(['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'NDR', 'DELIVERED']);
const field = 'mt-1 w-full rounded-lg border border-input bg-background px-3 text-[14px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';

const schema = z.object({
  occurredAt: z.string().min(1, 'When did this happen?'),
  location: z.string().max(120).optional(),
  customerMessage: z.string().max(CUSTOMER_MESSAGE_MAX, `At most ${CUSTOMER_MESSAGE_MAX} characters`).optional(),
  internalNote: z.string().max(1000).optional(),
  notifyCustomer: z.boolean(),
  ndrReason: z.string().optional(),
  deliveryConfirmed: z.boolean(),
});
type Values = z.infer<typeof schema>;

/** The form → API body, through the shared zod schema the API mirrors. */
export function toEventBody(target: ManualShipmentStatus, expected: ManualShipmentStatus, v: Values): { ok: true; body: RecordManualEventInput } | { ok: false; message: string } {
  const occurredAt = fromLocalInput(v.occurredAt);
  if (!occurredAt) return { ok: false, message: 'Enter when this happened.' };
  const req = requirementsFor(target);
  if (req.ndrReason && !v.ndrReason) return { ok: false, message: 'Choose why the delivery failed.' };
  if (req.deliveryConfirmed && !v.deliveryConfirmed) return { ok: false, message: 'Confirm you checked the delivery on the partner panel.' };
  const parsed = recordManualEventSchema.safeParse({
    expectedShipmentStatus: expected,
    status: target,
    occurredAt,
    ...(v.location?.trim() ? { location: v.location.trim() } : {}),
    ...(v.customerMessage?.trim() ? { customerMessage: v.customerMessage.trim() } : {}),
    ...(v.internalNote?.trim() ? { internalNote: v.internalNote.trim() } : {}),
    notifyCustomer: v.notifyCustomer,
    ...(req.ndrReason ? { ndrReason: v.ndrReason } : {}),
    ...(req.deliveryConfirmed ? { deliveryConfirmed: true } : {}),
  });
  return parsed.success ? { ok: true, body: parsed.data as RecordManualEventInput } : { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };
}

export function StatusUpdateDialog({
  open,
  onOpenChange,
  target,
  current,
  previousAt,
  pending,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: ManualShipmentStatus;
  current: ManualShipmentStatus;
  previousAt: string | null;
  pending: boolean;
  onSubmit: (body: RecordManualEventInput, key: string) => Promise<unknown>;
}) {
  const [requestKey, setRequestKey] = useState(newIdempotencyKey);
  const [error, setError] = useState<string | null>(null);
  const req = requirementsFor(target);
  const visibleChange = ANNOUNCED.has(target) && !(target === 'IN_TRANSIT' && (current === 'PICKED_UP' || current === 'IN_TRANSIT'));
  const form = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    setRequestKey(newIdempotencyKey());
    setError(null);
    form.reset({
      occurredAt: toLocalInput(new Date().toISOString()),
      location: '',
      customerMessage: DEFAULT_CUSTOMER_MESSAGES[target],
      internalNote: '',
      notifyCustomer: visibleChange,
      ndrReason: '',
      deliveryConfirmed: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset when the dialog opens for a target
  }, [open, target]);

  const submit = form.handleSubmit(async (v) => {
    const built = toEventBody(target, current, v);
    if (!built.ok) return setError(built.message);
    if (previousAt && new Date(built.body.occurredAt) < new Date(previousAt)) return setError('The time cannot be earlier than the previous update.');
    try {
      await onSubmit(built.body, requestKey);
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed.');
    }
  });

  const message = form.watch('customerMessage') ?? '';
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[92vh] max-w-lg overflow-y-auto"
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            void submit();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{ACTION_LABELS[target]}</DialogTitle>
          <DialogDescription>Record what the partner panel shows. Ctrl/⌘ + Enter saves.</DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
          <div>
            <label className="block text-[13px] font-medium">
              When
              <input className={`${field} h-11`} type="datetime-local" {...form.register('occurredAt')} />
            </label>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {quickTimes(new Date()).map((c) => (
                <button key={c.label} type="button" className="min-h-[36px] rounded-full border px-3 text-[12px] hover:bg-accent" onClick={() => form.setValue('occurredAt', toLocalInput(c.iso))}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          {req.ndrReason ? (
            <label className="block text-[13px] font-medium">
              Why did the delivery fail?
              <select className={`${field} h-11`} {...form.register('ndrReason')}>
                <option value="">Choose a reason</option>
                {NDR_REASONS.map((r) => (
                  <option key={r} value={r}>{NDR_REASON_ADMIN_LABELS[r]}</option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="block text-[13px] font-medium">
            Location (optional)
            <input className={`${field} h-11`} {...form.register('location')} />
          </label>
          <label className="block text-[13px] font-medium">
            Message to the customer
            <textarea className={`${field} h-20 py-2`} {...form.register('customerMessage')} />
            <span className={`mt-0.5 block text-right text-[11px] ${message.length > CUSTOMER_MESSAGE_MAX ? 'text-destructive' : 'text-muted-foreground'}`}>
              {message.length}/{CUSTOMER_MESSAGE_MAX}
            </span>
          </label>
          <label className="block text-[13px] font-medium">
            Internal note (staff only)
            <textarea className={`${field} h-16 py-2`} {...form.register('internalNote')} />
          </label>
          {req.deliveryConfirmed ? (
            <label className="flex min-h-[44px] items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3 text-[13px] font-medium">
              <input type="checkbox" className="h-5 w-5" {...form.register('deliveryConfirmed')} />
              I checked the delivery on the partner panel
            </label>
          ) : null}
          <label className="flex min-h-[44px] items-center gap-3 text-[13px]">
            <input type="checkbox" className="h-5 w-5" {...form.register('notifyCustomer')} />
            Notify the customer (email, push{visibleChange ? ', SMS' : ''})
          </label>
          {error ? <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-[13px] text-destructive">{error}</p> : null}
          <button type="submit" className="sr-only">Save</button>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Close</Button>
          <Button onClick={() => void submit()} loading={pending} disabled={pending} variant={target === 'NDR' ? 'destructive' : 'default'}>
            {ACTION_LABELS[target]}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "Booking cancelled on the partner panel" (before pickup) and the super-admin correction share this. */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  minLength,
  confirmCheckbox,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  minLength: number;
  confirmCheckbox?: string;
  pending: boolean;
  onConfirm: (reason: string, key: string) => Promise<unknown>;
}) {
  const [reason, setReason] = useState('');
  const [ticked, setTicked] = useState(false);
  const [key, setKey] = useState(newIdempotencyKey);
  useEffect(() => {
    if (open) {
      setReason('');
      setTicked(false);
      setKey(newIdempotencyKey());
    }
  }, [open]);
  const ok = reason.trim().length >= minLength && (!confirmCheckbox || ticked);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <label className="block text-[13px] font-medium">
          Reason (at least {minLength} characters)
          <textarea className={`${field} h-20 py-2`} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </label>
        {confirmCheckbox ? (
          <label className="flex min-h-[44px] items-center gap-3 text-[13px] font-medium">
            <input type="checkbox" className="h-5 w-5" checked={ticked} onChange={(e) => setTicked(e.target.checked)} />
            {confirmCheckbox}
          </label>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Close</Button>
          <Button variant="destructive" disabled={!ok || pending} loading={pending} onClick={async () => { await onConfirm(reason.trim(), key).then(() => onOpenChange(false)).catch(() => undefined); }}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export { CORRECTION_REASON_MIN };
