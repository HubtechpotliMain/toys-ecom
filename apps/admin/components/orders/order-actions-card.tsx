'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Settings2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import type { OrderDetail } from '@/lib/api';
import { DetailCard } from './order-detail-ui';

const OVERRIDE_TARGETS = ['delivered', 'completed'];
const REASON_MIN = 10;

/**
 * Manual status changes and cancellation. The buttons come from the server's
 * list of permitted targets (lifecycle-legal AND payment-cleared); delivery
 * overrides — which replace the courier's tracking — need a written reason, and
 * the server enforces that too.
 */
export function OrderActionsCard({
  order,
  blocked,
  pending,
  cancelling,
  onTransition,
  onCancel,
}: {
  order: OrderDetail;
  /** Payment not settled: fulfilment actions are unavailable. */
  blocked: boolean;
  pending: boolean;
  cancelling: boolean;
  onTransition: (status: string, notes: string) => Promise<unknown> | void;
  onCancel: (reason: string) => Promise<unknown> | void;
}) {
  const [notes, setNotes] = useState('');
  const allowed = order.adminTransitions ?? [];

  const transition = async (status: string) => {
    const isOverride = OVERRIDE_TARGETS.includes(status);
    if (isOverride && notes.trim().length < REASON_MIN) {
      toast.error(`Marking an order ${status} by hand overrides the courier’s tracking. Enter a reason (${REASON_MIN}+ characters) first.`);
      return;
    }
    const label = status.replace(/_/g, ' ');
    if (window.confirm(`${isOverride ? 'Manual override: move' : 'Move'} order ${order.orderNumber} to "${label}"?`)) {
      await onTransition(status, notes);
      setNotes('');
    }
  };

  const needsReason = allowed.some((s) => OVERRIDE_TARGETS.includes(s));

  return (
    <DetailCard title="Manage order" icon={<Settings2 className="h-4 w-4" aria-hidden />}>
      <div className="space-y-2.5">
        <label className="block text-xs font-medium text-muted-foreground" htmlFor="order-notes">
          {needsReason ? 'Reason (required for a delivery override)' : 'Note (optional)'}
        </label>
        <input
          id="order-notes"
          className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
          placeholder={needsReason ? 'e.g. Courier confirmed handover by phone' : 'Add a note to the history'}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        {allowed.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {blocked
              ? 'No status changes are available until the payment is settled.'
              : 'No manual status changes apply. Confirmation, refunds and cancellation run through their own workflows.'}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {allowed.map((status) => (
            <Button key={status} size="sm" variant="outline" disabled={pending} onClick={() => void transition(status)}>
              → {status.replace(/_/g, ' ')}
              {OVERRIDE_TARGETS.includes(status) ? ' (override)' : ''}
            </Button>
          ))}
          {order.canCancel ? (
            <Button
              size="sm"
              variant="destructive"
              disabled={cancelling}
              onClick={() => {
                if (window.confirm(`Cancel order ${order.orderNumber}? This cannot be undone.`)) {
                  void onCancel(notes.trim() || 'Cancelled by admin');
                  setNotes('');
                }
              }}
            >
              Cancel order
            </Button>
          ) : null}
        </div>
      </div>
    </DetailCard>
  );
}
