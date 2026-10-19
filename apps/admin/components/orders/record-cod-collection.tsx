'use client';

import { useState } from 'react';
import { Banknote } from 'lucide-react';
import { Button } from '@repo/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@repo/ui/dialog';
import type { OrderDetail } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { formatCurrency } from '@/lib/utils';

export interface CodCollectionInput {
  amount: number;
  reference: string;
  collectedOn: string;
  notes?: string;
}

/** Today's calendar date in IST, as YYYY-MM-DD — the business day the API validates against. */
export function istToday(now = new Date()) {
  return new Date(now.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);
}

const inputClass = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

/**
 * "Record COD collection" for a delivered COD order.
 *
 * Shown only when the API says collection can be recorded (`codCollection.blocker`
 * is null) and the admin holds payments:write. The server re-checks everything —
 * delivered, customer-confirmed, not already recorded, amount equal to the
 * order total — so this form only collects the remittance facts.
 */
export function RecordCodCollection({
  order,
  canRecord,
  pending,
  onSubmit,
}: {
  order: OrderDetail;
  canRecord: boolean;
  pending: boolean;
  onSubmit: (input: CodCollectionInput) => Promise<unknown>;
}) {
  const info = order.codCollection;
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(info?.expectedAmount ?? '');
  const [reference, setReference] = useState('');
  const [collectedOn, setCollectedOn] = useState(istToday());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!info) return null;
  if (info.blocker) {
    // Already collected, or not yet collectable — say which, never offer a button.
    return info.blocker.code === 'COD_ALREADY_COLLECTED' ? null : (
      <p className="text-xs text-muted-foreground">COD collection: {info.blocker.message}</p>
    );
  }
  if (!canRecord) {
    return (
      <p className="text-xs text-muted-foreground">
        Delivered — collection not yet recorded. Recording it needs the payments permission.
      </p>
    );
  }

  const expected = Number(info.expectedAmount);
  const typed = Number(amount);
  const amountMatches = Number.isFinite(typed) && Math.round(typed * 100) === Math.round(expected * 100);
  const referenceOk = /^[\w\-/.# ]{3,100}$/.test(reference.trim());
  const valid = amountMatches && referenceOk && Boolean(collectedOn);

  const submit = async () => {
    setError(null);
    try {
      await onSubmit({ amount: typed, reference: reference.trim(), collectedOn, notes: notes.trim() || undefined });
      setOpen(false);
    } catch (err) {
      setError(getQueryErrorMessage(err));
    }
  };

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Banknote className="mr-1.5 h-4 w-4" aria-hidden />
        Record COD collection
      </Button>
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record COD collection</DialogTitle>
            <DialogDescription>
              Confirm that the courier&apos;s cash for {order.orderNumber} has reached you. This marks the payment as
              received and is recorded in the order history with your name and the reference.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid) void submit();
            }}
          >
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Amount received (₹)</span>
              <input
                className={inputClass}
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={!amountMatches}
              />
              <span className={amountMatches ? 'text-xs text-muted-foreground' : 'text-xs text-red-700 dark:text-red-300'}>
                Must equal the order total, {formatCurrency(info.expectedAmount)}. A short or excess remittance is a
                courier dispute — don&apos;t record it here.
              </span>
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Remittance reference</span>
              <input
                className={inputClass}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="UTR or Shiprocket remittance ID"
                maxLength={100}
                required
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Received on (IST)</span>
              <input
                type="date"
                className={inputClass}
                value={collectedOn}
                max={istToday()}
                onChange={(e) => setCollectedOn(e.target.value)}
                required
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Notes (optional)</span>
              <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
            </label>
            {error ? (
              <p role="alert" className="text-sm text-red-700 dark:text-red-300">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" disabled={!valid || pending}>
                Record {Number.isFinite(typed) ? formatCurrency(typed) : ''} received
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
