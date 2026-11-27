import {
  AlertTriangle,
  Ban,
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  Hourglass,
  Package,
  PackageCheck,
  PauseCircle,
  RotateCcw,
  ShieldAlert,
  Truck,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@repo/ui/utils';
import {
  PILL_CLASS,
  deriveShipmentStage,
  presentNextAction,
  presentOrderStatus,
  presentPaymentState,
  type PillStyle,
} from './order-status-model';

const pill =
  'inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-1 text-xs font-semibold leading-none';

const ORDER_ICON: Record<string, LucideIcon> = {
  pending: Clock,
  confirmed: CheckCircle2,
  processing: Package,
  packed: PackageCheck,
  ready_to_ship: Truck,
  shipped: Truck,
  out_for_delivery: Truck,
  delivered: CheckCircle2,
  completed: CheckCircle2,
  on_hold: PauseCircle,
  cancelled: XCircle,
  failed: AlertTriangle,
  refunded: RotateCcw,
  partially_refunded: RotateCcw,
  partially_returned: RotateCcw,
};

function Pill({
  style,
  icon: Icon,
  children,
  title,
  className,
}: {
  style: PillStyle;
  icon?: LucideIcon;
  children: React.ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <span className={cn(pill, PILL_CLASS[style], className)} title={title}>
      {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden /> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

/** Order lifecycle status. Text + icon + colour — never colour alone. */
export function OrderStatusBadge({ status, className }: { status: string | null | undefined; className?: string }) {
  const p = presentOrderStatus(status);
  return (
    <Pill style={p.style} icon={ORDER_ICON[String(status)] ?? Ban} className={className}>
      <span className="sr-only">Order status: </span>
      {p.label}
    </Pill>
  );
}

/**
 * Payment method and verified payment state, e.g. "Prepaid · Paid" or
 * "COD · Confirmed". `paymentState` comes from the API; this never infers it
 * from the raw columns.
 */
export function PaymentStateBadge({
  paymentState,
  paymentMethod,
  amount,
  className,
}: {
  paymentState: string | null | undefined;
  paymentMethod: string | null | undefined;
  /** Shown as the expected COD collection, never as money received. */
  amount?: string | null;
  className?: string;
}) {
  const p = presentPaymentState(paymentState, paymentMethod);
  const Icon: LucideIcon =
    paymentState === 'refund_pending'
      ? Clock
      : paymentState === 'refunded'
        ? RotateCcw
        : paymentState === 'payment_failed'
          ? AlertTriangle
          : paymentState === 'verification_required'
            ? ShieldAlert
            : paymentState === 'cod_collected' || paymentState === 'paid'
              ? p.method === 'COD'
                ? Banknote
                : CreditCard
              : p.method === 'COD'
                ? Banknote
                : Hourglass;
  const showCollect = p.method === 'COD' && amount && (paymentState === 'cod_confirmed' || paymentState === 'cod_collection_unrecorded');
  return (
    <div className={cn('min-w-0', className)}>
      <Pill style={p.style} icon={paymentState === 'paid' ? CheckCircle2 : Icon} title={p.description}>
        <span className="sr-only">Payment: </span>
        {p.label}
      </Pill>
      <span className="sr-only">{p.description}</span>
      {showCollect ? (
        <p className="mt-1 truncate pl-1 text-[11px] tabular-nums text-muted-foreground">Collect {amount} on delivery</p>
      ) : null}
    </div>
  );
}

/** Shipment column badge, derived from order status and shipment facts. */
export function ShipmentBadge({
  orderStatus,
  shipment,
  className,
}: {
  orderStatus: string;
  shipment?: { status?: string | null; awbCode?: string | null; hasLabel?: boolean; created?: boolean } | null;
  className?: string;
}) {
  const p = deriveShipmentStage(orderStatus, shipment);
  if (!p) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <Pill style={p.style} icon={Truck} title={shipment?.awbCode ? `AWB ${shipment.awbCode}` : undefined} className={className}>
      <span className="sr-only">Shipment: </span>
      {p.label}
    </Pill>
  );
}

export function NextActionLabel({
  action,
  status,
  shipmentStatus,
  className,
}: {
  action: string | null | undefined;
  status?: string;
  shipmentStatus?: string | null;
  className?: string;
}) {
  const p = presentNextAction(action, { status, shipmentStatus });
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-xs font-medium',
        p.exception ? 'text-red-700 dark:text-red-300' : p.actionable ? 'text-foreground' : 'text-muted-foreground',
        className,
      )}
    >
      {p.exception ? <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden /> : null}
      <span className="truncate">{p.label}</span>
    </span>
  );
}

/**
 * A live courier_shipments booking (manual or Amazon) in the orders list:
 * partner · AWB · status, with a "Manual" badge for hand-booked parcels.
 * Falls back to the Shiprocket badge when there is none.
 */
export function CourierShipmentCell({
  orderStatus,
  shipment,
  courierShipment,
}: {
  orderStatus: string;
  shipment?: { status?: string | null; awbCode?: string | null; hasLabel?: boolean; created?: boolean } | null;
  courierShipment?: { provider: string; status: string; trackingId: string | null; carrierName: string | null; manual: boolean } | null;
}) {
  if (!courierShipment) return <ShipmentBadge orderStatus={orderStatus} shipment={shipment} />;
  const status = courierShipment.status.replace(/_/g, ' ').toLowerCase();
  return (
    <div className="min-w-0 text-[12px] leading-tight" title={courierShipment.trackingId ? `AWB ${courierShipment.trackingId}` : undefined}>
      <p className="flex items-center gap-1 truncate font-medium">
        {courierShipment.manual ? (
          <span className="rounded bg-violet-100 px-1 py-px text-[10px] font-semibold uppercase text-violet-900">Manual</span>
        ) : null}
        <span className="truncate">{courierShipment.carrierName ?? courierShipment.provider}</span>
      </p>
      <p className="truncate font-mono text-[11px] text-muted-foreground">{courierShipment.trackingId ?? '—'}</p>
      <p className="truncate capitalize text-muted-foreground">{status}</p>
    </div>
  );
}
