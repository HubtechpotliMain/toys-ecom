import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Truck, ExternalLink } from 'lucide-react';
import { CopyButton } from '@/components/common/CopyButton';
import { cn } from '@/lib/utils';
import type { OrderDetail } from '@/lib/api-types';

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
 * Order Tracking card — always shown (not gated behind a courier/AWB
 * existing yet), so a customer sees their order number immediately and the
 * tracking number the moment a courier picks it up. Both are one-tap
 * copyable: customers otherwise have to carefully select-and-copy an AWB
 * number by hand to paste into a courier's own tracking site.
 */
export function OrderShipmentCard({ orderNumber, shipment }: OrderTrackingCardProps) {
  const statusLabel = shipment?.status ? STATUS_LABEL[shipment.status] ?? shipment.status : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Truck className="h-4 w-4" aria-hidden />
          Order Tracking
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <TrackingRow label="Order number" value={orderNumber} />

        {shipment?.awbCode ? (
          <TrackingRow label="Tracking number" value={shipment.awbCode} />
        ) : (
          <p className="text-muted-foreground">
            A tracking number will appear here once your order ships.
          </p>
        )}

        {shipment?.courierName && (
          <p>
            <span className="text-muted-foreground">Courier:</span> {shipment.courierName}
          </p>
        )}

        {statusLabel && (
          <p className="flex items-center gap-2">
            <span className="text-muted-foreground">Status:</span>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-xs font-semibold capitalize',
                shipment?.status === 'delivered'
                  ? 'bg-success/15 text-success'
                  : shipment?.status === 'rto' || shipment?.status === 'cancelled'
                    ? 'bg-destructive/15 text-destructive'
                    : 'bg-primary/10 text-primary',
              )}
            >
              {statusLabel}
            </span>
          </p>
        )}

        {shipment?.trackingUrl && (
          <a
            href={shipment.trackingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
          >
            Track on courier site <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        )}
      </CardContent>
    </Card>
  );
}

function TrackingRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate font-mono text-sm font-semibold">{value}</p>
      </div>
      <CopyButton value={value} label={label} />
    </div>
  );
}
