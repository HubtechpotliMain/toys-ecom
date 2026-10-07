import { Banknote, CreditCard, RotateCcw, TriangleAlert, Wallet } from 'lucide-react';
import { Badge } from '@repo/ui/badge';
import { formatCurrency } from '@/lib/utils';

/**
 * Presentation-only payment view for the orders screen.
 *
 * This component changes NO logic: it reads the same `paymentMethod` and
 * `paymentStatus` the API already returns and only decides how to say them.
 *
 * The reason it exists is that the raw pair is genuinely misleading on screen.
 * "Payment: Pending / Online" and "Payment: Pending / COD" render identically,
 * yet one means *the customer has not paid, do not ship* and the other means
 * *the courier collects on delivery, ship it*. An operator cannot act on a word
 * that means two opposite things, so the method leads and the state qualifies
 * it — never the other way round.
 *
 * `captured` is this system's "money received" state. It is not renamed here,
 * only translated for display.
 */

type PaymentTone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

interface PaymentPresentation {
  /** Leading label. Always the literal word, never colour alone. */
  label: string;
  /** Second line: what actually happened to the money. */
  detail: string;
  tone: PaymentTone;
  Icon: typeof CreditCard;
  /** Spelled-out sentence for screen readers and the title attribute. */
  srText: string;
}

/**
 * Derives the display from the two stored values. Pure, and deliberately
 * exported so the presentation can be asserted in tests without rendering.
 */
export function presentPayment(
  paymentMethod: string | null | undefined,
  paymentStatus: string | null | undefined,
  totalAmount: string | number | null | undefined,
): PaymentPresentation {
  const isCod = String(paymentMethod ?? '').trim().toLowerCase() === 'cod';
  const status = String(paymentStatus ?? '').trim().toLowerCase();
  const amount = formatCurrency(totalAmount ?? 0);

  if (status === 'refunded') {
    return {
      label: isCod ? 'COD' : 'PREPAID',
      detail: `Refunded ${amount}`,
      tone: 'neutral',
      Icon: RotateCcw,
      srText: `${isCod ? 'Cash on delivery' : 'Prepaid'} order, refunded ${amount}`,
    };
  }

  if (isCod) {
    // A COD order that is "pending" is behaving exactly as intended. Showing it
    // as a problem is what makes operators hesitate over a shippable order.
    return status === 'captured'
      ? {
          label: 'COD',
          detail: `Collected ${amount}`,
          tone: 'success',
          Icon: Banknote,
          srText: `Cash on delivery, ${amount} already collected`,
        }
      : {
          label: 'COD',
          detail: `Collect ${amount}`,
          tone: 'warning',
          Icon: Banknote,
          srText: `Cash on delivery, courier must collect ${amount}`,
        };
  }

  if (status === 'captured') {
    return {
      label: 'PREPAID',
      detail: `Paid ${amount}`,
      tone: 'success',
      Icon: CreditCard,
      srText: `Prepaid, ${amount} paid`,
    };
  }

  if (status === 'failed') {
    return {
      label: 'PREPAID',
      detail: 'Payment failed',
      tone: 'danger',
      Icon: TriangleAlert,
      srText: 'Prepaid order, the payment failed — not paid',
    };
  }

  // 'pending' and 'authorized'. Authorized money is held, not captured, so it
  // is not ours yet and must not read as paid.
  return {
    label: 'PREPAID',
    detail: status === 'authorized' ? 'Authorized, not captured' : 'Awaiting payment',
    tone: 'warning',
    Icon: Wallet,
    srText: `Prepaid order, ${amount} not yet received`,
  };
}

interface PaymentBadgeProps {
  paymentMethod: string | null | undefined;
  paymentStatus: string | null | undefined;
  totalAmount: string | number | null | undefined;
  /** `compact` drops the second line, for dense rows. */
  compact?: boolean;
  className?: string;
}

export function PaymentBadge({
  paymentMethod,
  paymentStatus,
  totalAmount,
  compact = false,
  className,
}: PaymentBadgeProps) {
  const { label, detail, tone, Icon, srText } = presentPayment(
    paymentMethod,
    paymentStatus,
    totalAmount,
  );

  return (
    <div className={className} title={srText}>
      <Badge variant={tone} className="gap-1.5 whitespace-nowrap tracking-wide">
        {/* Icon + word together: the colour is reinforcement, never the signal. */}
        <Icon className="h-3 w-3 shrink-0" aria-hidden />
        {label}
      </Badge>
      {compact ? null : (
        <p className="mt-1 truncate text-xs font-medium tabular-nums text-muted-foreground">
          {detail}
        </p>
      )}
      <span className="sr-only">{srText}</span>
    </div>
  );
}
