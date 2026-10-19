'use client';

import { useState } from 'react';
import { CheckCircle2, Download, Loader2, XCircle } from 'lucide-react';
import { Button } from '@repo/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@repo/ui/dialog';
import type { BulkOrderResult, OrderListItem } from '@/lib/api';

export type BulkKind = 'processing' | 'shipments' | 'cancel';

const BULK_COPY: Record<BulkKind, { title: string; verb: string; describe: (n: number) => string; destructive?: boolean }> = {
  processing: {
    title: 'Mark as processing',
    verb: 'Mark processing',
    describe: (n) =>
      `Move ${n} confirmed order(s) into processing. Each order is checked on the server; unpaid, unconfirmed or already-advanced orders are refused individually and listed afterwards.`,
  },
  shipments: {
    title: 'Create Shiprocket shipments',
    verb: 'Create shipments',
    describe: (n) =>
      `Create a Shiprocket shipment for ${n} order(s), one at a time. Orders without verified payment or COD confirmation, or with missing package data, are refused and listed with the reason. Existing shipments are reused, never duplicated.`,
  },
  cancel: {
    title: 'Cancel orders',
    verb: 'Cancel orders',
    describe: (n) =>
      `Cancel ${n} order(s). Captured prepaid payments are refunded through the gateway and stock is restocked. Orders that can no longer be cancelled are refused individually. This cannot be undone.`,
    destructive: true,
  },
};

/** Which selected orders a bulk action could apply to — a preview; the server decides. */
export function eligibleFor(kind: BulkKind, orders: OrderListItem[]) {
  if (kind === 'processing') return orders.filter((o) => o.status === 'confirmed' && o.paymentSettled);
  if (kind === 'shipments') {
    return orders.filter(
      (o) => o.paymentSettled && ['confirmed', 'processing', 'packed', 'ready_to_ship'].includes(o.status) && !o.shipment?.created,
    );
  }
  return orders.filter((o) => ['pending', 'confirmed', 'processing', 'packed', 'ready_to_ship'].includes(o.status));
}

export function BulkActionBar({
  selected,
  onRun,
  onExport,
  onClear,
  exporting,
  canCancel,
}: {
  selected: OrderListItem[];
  onRun: (kind: BulkKind, ids: string[]) => Promise<BulkOrderResult>;
  onExport: () => void;
  onClear: () => void;
  exporting: boolean;
  canCancel: boolean;
}) {
  const [pending, setPending] = useState<BulkKind | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ kind: BulkKind; data: BulkOrderResult } | null>(null);

  if (!selected.length && !result) return null;

  const confirm = async () => {
    if (!pending) return;
    setRunning(true);
    try {
      const data = await onRun(pending, selected.map((o) => o.id));
      setResult({ kind: pending, data });
    } finally {
      setRunning(false);
      setPending(null);
    }
  };

  const kinds: BulkKind[] = canCancel ? ['processing', 'shipments', 'cancel'] : ['processing', 'shipments'];

  return (
    <>
      {selected.length ? (
        <div
          role="region"
          aria-label="Bulk actions"
          className="sticky top-2 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-[12px] border border-black/[0.08] bg-card px-3 py-2.5 shadow-soft"
        >
          <span className="mr-1 text-sm font-semibold">{selected.length} selected</span>
          {kinds.map((kind) => {
            const n = eligibleFor(kind, selected).length;
            return (
              <Button
                key={kind}
                size="sm"
                variant={BULK_COPY[kind].destructive ? 'destructive' : 'outline'}
                disabled={n === 0 || running}
                title={n === 0 ? 'None of the selected orders qualify' : undefined}
                onClick={() => setPending(kind)}
              >
                {BULK_COPY[kind].verb} ({n})
              </Button>
            );
          })}
          <Button size="sm" variant="outline" onClick={onExport} disabled={exporting}>
            <Download className="mr-1 h-4 w-4" aria-hidden />
            Export selected
          </Button>
          <Button size="sm" variant="ghost" onClick={onClear}>
            Clear selection
          </Button>
        </div>
      ) : null}

      <Dialog open={pending !== null} onOpenChange={(open) => !open && !running && setPending(null)}>
        <DialogContent className="sm:max-w-md">
          {pending ? (
            <>
              <DialogHeader>
                <DialogTitle>{BULK_COPY[pending].title}</DialogTitle>
                <DialogDescription>{BULK_COPY[pending].describe(selected.length)}</DialogDescription>
              </DialogHeader>
              {selected.length > eligibleFor(pending, selected).length ? (
                <p className="text-sm text-muted-foreground">
                  {selected.length - eligibleFor(pending, selected).length} selected order(s) do not appear to qualify. All{' '}
                  {selected.length} are sent; the server checks each one and every refusal is listed with its reason.
                </p>
              ) : null}
              <DialogFooter>
                <Button variant="outline" onClick={() => setPending(null)} disabled={running}>
                  Back
                </Button>
                <Button
                  variant={BULK_COPY[pending].destructive ? 'destructive' : 'default'}
                  onClick={() => void confirm()}
                  disabled={running}
                >
                  {running ? <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden /> : null}
                  {BULK_COPY[pending].verb}
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={result !== null} onOpenChange={(open) => !open && setResult(null)}>
        <DialogContent className="sm:max-w-lg">
          {result ? (
            <>
              <DialogHeader>
                <DialogTitle>{BULK_COPY[result.kind].title}: results</DialogTitle>
                <DialogDescription>
                  {result.data.succeeded} succeeded · {result.data.failed} failed · {result.data.total} sent
                </DialogDescription>
              </DialogHeader>
              <ul className="max-h-80 space-y-1.5 overflow-y-auto text-sm" aria-label="Per-order results">
                {[...result.data.results]
                  .sort((a, b) => Number(a.ok) - Number(b.ok))
                  .map((r) => (
                    <li key={r.id} className="flex items-start gap-2">
                      {r.ok ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Succeeded" />
                      ) : (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-label="Failed" />
                      )}
                      <span className="min-w-0">
                        <span className="font-medium">{r.orderNumber ?? r.id}</span>
                        {r.ok ? null : <span className="block break-words text-muted-foreground">{r.error}</span>}
                      </span>
                    </li>
                  ))}
              </ul>
              <DialogFooter>
                <Button onClick={() => setResult(null)}>Done</Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
