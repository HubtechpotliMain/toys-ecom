import { CheckCircle2, CircleSlash } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import type { OrderDetail } from '@/lib/api';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { PaymentStateBadge } from './order-badges';
import { presentPaymentState } from './order-status-model';
import { RecordCodCollection, type CodCollectionInput } from './record-cod-collection';

function Row({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className={strong ? 'flex justify-between gap-3 border-t pt-2 text-base font-bold' : 'flex justify-between gap-3'}>
      <span className={strong ? '' : 'text-muted-foreground'}>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

const num = (v: string | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/** Price breakdown exactly as stored on the order — nothing recomputed. */
export function OrderMoneyCard({ order }: { order: OrderDetail }) {
  const isCod = order.paymentMethod === 'cod';
  const tax = num(order.taxAmount);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Summary</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1.5 text-sm">
        <Row label="Items subtotal" value={formatCurrency(order.subtotal)} />
        {num(order.discountAmount) > 0 ? <Row label="Discount" value={`− ${formatCurrency(order.discountAmount)}`} /> : null}
        <Row label="Delivery" value={num(order.shippingAmount) > 0 ? formatCurrency(order.shippingAmount) : 'Free'} />
        {num(order.codFee) > 0 ? <Row label="COD handling fee" value={formatCurrency(order.codFee)} /> : null}
        {tax > 0 ? (
          <Row
            label={`GST included${num(order.igst) > 0 ? ' (IGST)' : ' (CGST + SGST)'}`}
            value={formatCurrency(order.taxAmount)}
          />
        ) : null}
        <Row label="Order total" value={formatCurrency(order.totalAmount)} strong />
        {isCod ? (
          <p className="pt-1 text-xs text-muted-foreground">
            {order.paymentStatus === 'captured'
              ? 'COD collection recorded.'
              : `Courier to collect ${formatCurrency(order.totalAmount)} on delivery — expected, not received.`}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Evidence({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      {ok ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Yes" />
      ) : (
        <CircleSlash className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-label="No" />
      )}
      <span>{children}</span>
    </li>
  );
}

/**
 * Payment method, verified state, the evidence behind it, gateway transactions
 * and refunds. Read-only: payment state changes only through the gateway
 * webhook / verification and the refund workflow, never from this screen.
 */
export function OrderPaymentCard({
  order,
  canRecordCod = false,
  recordingCod = false,
  onRecordCod,
}: {
  order: OrderDetail;
  canRecordCod?: boolean;
  recordingCod?: boolean;
  onRecordCod?: (input: CodCollectionInput) => Promise<unknown>;
}) {
  const f = order.fulfillment;
  const isCod = order.paymentMethod === 'cod';
  const p = presentPaymentState(f?.paymentState, order.paymentMethod);
  const payments = order.payments ?? [];
  const refunds = order.refunds ?? [];
  const paymentEvents = (order.statusHistory ?? []).filter(
    (h) => h.eventType === 'payment' || (h.paymentStatusFrom && h.paymentStatusTo && h.paymentStatusFrom !== h.paymentStatusTo),
  );

  return (
    <Card id="payment">
      <CardHeader>
        <CardTitle className="text-lg">Payment</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="space-y-1.5">
          <PaymentStateBadge paymentState={f?.paymentState} paymentMethod={order.paymentMethod} />
          <p className="text-muted-foreground">{p.description}</p>
          <p className="text-xs text-muted-foreground">
            Stored payment status: <span className="font-mono">{order.paymentStatus}</span>
          </p>
        </div>

        {f ? (
          <ul className="space-y-1.5" aria-label="Payment evidence">
            {isCod ? (
              <Evidence ok={f.evidence.codConfirmed}>Customer confirmed this COD order (not an admin status change)</Evidence>
            ) : (
              <Evidence ok={f.evidence.verifiedCapture}>
                Verified gateway capture matching {formatCurrency(order.totalAmount)} {order.currency ?? 'INR'}
              </Evidence>
            )}
            <Evidence ok={f.paymentSettled}>Cleared for fulfillment</Evidence>
          </ul>
        ) : null}

        {isCod && onRecordCod ? (
          <RecordCodCollection order={order} canRecord={canRecordCod} pending={recordingCod} onSubmit={onRecordCod} />
        ) : null}

        {payments.length ? (
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Gateway transactions</p>
            <ul className="space-y-2">
              {payments.map((t) => (
                <li key={t.id} className="rounded-md border border-black/[0.06] p-2.5">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium capitalize">{t.status.replace(/_/g, ' ')}</span>
                    <span className="tabular-nums">{formatCurrency(t.amount, t.currency)}</span>
                  </div>
                  <p className="break-all text-xs text-muted-foreground">
                    {t.cashfreeOrderId ? `Cashfree order ${t.cashfreeOrderId}` : 'No gateway order id'}
                    {t.cashfreePaymentId ? ` · payment ${t.cashfreePaymentId}` : ''}
                    {t.paymentMethod ? ` · ${t.paymentMethod}` : ''}
                  </p>
                  <p className="text-xs text-muted-foreground">Updated {formatDateTime(t.updatedAt)}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : !isCod ? (
          <p className="text-xs text-muted-foreground">No gateway transaction has been recorded for this order.</p>
        ) : null}

        {paymentEvents.length ? (
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Payment timeline</p>
            <ol className="space-y-1 text-xs">
              {paymentEvents.map((h) => (
                <li key={h.id} className="flex justify-between gap-3">
                  <span>
                    {h.notes ?? `${h.paymentStatusFrom ?? '—'} → ${h.paymentStatusTo ?? '—'}`}
                    {h.actorType ? <span className="text-muted-foreground"> · {h.actorType}</span> : null}
                  </span>
                  <span className="shrink-0 text-muted-foreground">{formatDateTime(h.createdAt)}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        {refunds.length ? (
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Refunds</p>
            <ul className="space-y-1.5">
              {refunds.map((r) => (
                <li key={r.id} className="flex justify-between gap-3">
                  <span>
                    {r.refundNumber ?? 'Refund'} · <span className="capitalize">{r.status}</span> · {r.refundMethod}
                    {r.reason ? <span className="block text-xs text-muted-foreground">{r.reason}</span> : null}
                  </span>
                  <span className="shrink-0 tabular-nums">{formatCurrency(r.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
