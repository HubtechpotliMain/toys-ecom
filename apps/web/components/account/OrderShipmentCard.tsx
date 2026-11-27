import { AlertTriangle, ExternalLink, MessageCircle, Phone } from 'lucide-react';
import type { CustomerTracking } from '@repo/types';
import { CopyButton } from '@/components/common/CopyButton';
import type { OrderDetail } from '@/lib/api-types';
import { Panel } from './ui/primitives';
import { StatusText } from './ui/status';
import { toneStatus, whatsappHref } from './order-tracking';

interface OrderTrackingCardProps {
  orderNumber: string;
  shipment: OrderDetail['shipment'];
  /** Present while manual shipping is on; adds the delivery-failed and action-needed cards. */
  tracking?: CustomerTracking | null;
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Preparing shipment',
  label_generated: 'Label generated',
  picked_up: 'Picked up',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  rto: 'Returned to origin',
  cancelled: 'Cancelled',
};

/**
 * Always rendered, not gated behind a courier/AWB existing yet, so the
 * customer sees their order number immediately and the tracking number the
 * moment a courier picks the parcel up. Both are one-tap copyable: an AWB is
 * otherwise hand-selected character by character to paste into a courier's
 * own site.
 */
export function OrderShipmentCard({ orderNumber, shipment, tracking }: OrderTrackingCardProps) {
  // The unified shipment carries its own customer label; the legacy one is mapped here.
  const unified = Boolean(shipment?.statusLabel);
  const statusLabel = shipment?.statusLabel ?? (shipment?.status ? (STATUS_LABEL[shipment.status] ?? shipment.status) : null);
  const toneOf = unified && shipment?.status ? toneStatus(shipment.status) : shipment?.status;

  return (
    <Panel className="p-4">
      <div className="space-y-2">
        <CopyRow label="Order number" value={orderNumber} />
        {shipment?.awbCode ? (
          <CopyRow label="Tracking number" value={shipment.awbCode} />
        ) : (
          <p className="text-sm text-muted-foreground">
            A tracking number will appear here once your order ships.
          </p>
        )}
      </div>

      {(shipment?.courierName || statusLabel) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          {statusLabel && <StatusText status={toneOf} label={statusLabel} />}
          {shipment?.courierName && (
            <span className="min-w-0 truncate text-muted-foreground">
              via {shipment.courierName}
            </span>
          )}
        </div>
      )}

      {shipment?.trackingUrl && (
        <a
          href={shipment.trackingUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 rounded text-sm font-semibold text-joy-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
        >
          {unified && shipment?.courierName ? `Track on ${shipment.courierName}` : 'Track on courier site'}
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      )}

      {tracking?.exception === 'delivery_failed' && (
        <ActionCard
          title="Couldn't deliver"
          body="Contact us to reschedule or fix your address and the courier will try again."
          support={tracking.support}
          orderNumber={orderNumber}
        />
      )}
      {tracking?.actionNeeded && (
        <ActionCard title="Action needed" body={tracking.actionNeeded.message} support={tracking.support} orderNumber={orderNumber} />
      )}
    </Panel>
  );
}

function ActionCard({
  title,
  body,
  support,
  orderNumber,
}: {
  title: string;
  body: string;
  support: CustomerTracking['support'];
  orderNumber: string;
}) {
  const wa = whatsappHref(support?.whatsapp, orderNumber);
  return (
    <div role="alert" className="mt-3 rounded-xl border border-ember-600/30 bg-ember-600/5 p-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-ember-700">
        <AlertTriangle className="h-4 w-4" aria-hidden />
        {title}
      </p>
      <p className="mt-1 text-sm text-foreground">{body}</p>
      {support ? (
        <div className="mt-2 flex flex-wrap gap-2">
          <a href={`tel:${support.phoneTel}`} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-joy-600 px-3 text-sm font-semibold text-white hover:bg-joy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500">
            <Phone className="h-4 w-4" aria-hidden /> Call {support.phoneDisplay}
          </a>
          {wa ? (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500">
              <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp us
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/40 px-3 py-2">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate font-mono text-sm font-semibold text-foreground">{value}</p>
      </div>
      <CopyButton value={value} label={label} />
    </div>
  );
}
