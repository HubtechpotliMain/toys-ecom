import { ExternalLink } from 'lucide-react';
import { CopyButton } from '@/components/common/CopyButton';
import type { OrderDetail } from '@/lib/api-types';
import { Panel } from './ui/primitives';
import { StatusText } from './ui/status';

interface OrderTrackingCardProps {
  orderNumber: string;
  shipment: OrderDetail['shipment'];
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
export function OrderShipmentCard({ orderNumber, shipment }: OrderTrackingCardProps) {
  const statusLabel = shipment?.status
    ? (STATUS_LABEL[shipment.status] ?? shipment.status)
    : null;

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
          {statusLabel && <StatusText status={shipment?.status} label={statusLabel} />}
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
          Track on courier site
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      )}
    </Panel>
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
