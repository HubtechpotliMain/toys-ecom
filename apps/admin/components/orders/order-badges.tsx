import {
  AlertTriangle,
  Ban,
  Banknote,
  CheckCheck,
  CircleCheck,
  CircleDashed,
  Clock,
  CreditCard,
  Package,
  PackageCheck,
  RotateCcw,
  ShieldAlert,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@repo/ui/utils';
import {
  TONE_CLASS,
  presentNextAction,
  presentOrderStatus,
  presentPaymentState,
  presentShipmentStatus,
  type Tone,
} from './order-status-model';

const pill =
  'inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold';

const ORDER_ICON: Record<string, LucideIcon> = {
  pending: Clock,
  confirmed: CircleCheck,
  processing: CircleDashed,
  packed: Package,
  ready_to_ship: PackageCheck,
  shipped: Truck,
  out_for_delivery: Truck,
  delivered: CheckCheck,
  completed: CheckCheck,
  cancelled: Ban,
  failed: AlertTriangle,
  refunded: RotateCcw,
  partially_refunded: RotateCcw,
  partially_returned: RotateCcw,
};

function Pill({ tone, icon: Icon, children, title }: { tone: Tone; icon?: LucideIcon; children: React.ReactNode; title?: string }) {
  return (
    <span className={cn(pill, TONE_CLASS[tone])} title={title}>
      {Icon ? <Icon className="h-3 w-3 shrink-0" aria-hidden /> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

/** Order lifecycle status. Text + icon + colour — never colour alone. */
export function OrderStatusBadge({ status }: { status: string | null | undefined }) {
  const p = presentOrderStatus(status);
  return (
    <Pill tone={p.tone} icon={ORDER_ICON[String(status)]}>
      <span className="sr-only">Order status: </span>
      {p.label}
    </Pill>
  );
}

/**
 * Payment method and verified payment state, e.g. "PREPAID · PAID" or
 * "COD · CONFIRMATION REQUIRED". `paymentState` comes from the API; this never
 * infers it from the raw columns.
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
  const Icon = p.method === 'COD' ? Banknote : p.tone === 'amber' && paymentState === 'verification_required' ? ShieldAlert : CreditCard;
  const showCollect = p.method === 'COD' && amount && (paymentState === 'cod_confirmed' || paymentState === 'cod_collection_unrecorded');
  return (
    <div className={cn('min-w-0', className)}>
      <Pill tone={p.tone} icon={Icon} title={p.description}>
        {p.method} · {p.state}
      </Pill>
      <span className="sr-only">{p.description}</span>
      {showCollect ? (
        <p className="mt-1 truncate text-xs tabular-nums text-muted-foreground">Expected to collect {amount}</p>
      ) : null}
    </div>
  );
}

export function ShipmentBadge({ status, awbCode }: { status: string | null | undefined; awbCode?: string | null }) {
  const p = presentShipmentStatus(status);
  if (!p) return <span className="text-xs text-muted-foreground">No shipment</span>;
  return (
    <Pill tone={p.tone} icon={Truck} title={awbCode ? `AWB ${awbCode}` : undefined}>
      <span className="sr-only">Shipment: </span>
      {p.label}
    </Pill>
  );
}

export function NextActionLabel({ action, className }: { action: string | null | undefined; className?: string }) {
  const p = presentNextAction(action);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-xs font-medium',
        p.actionable ? 'text-foreground' : 'text-muted-foreground',
        className,
      )}
    >
      {p.actionable ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden /> : null}
      <span className="truncate">{p.label}</span>
    </span>
  );
}
