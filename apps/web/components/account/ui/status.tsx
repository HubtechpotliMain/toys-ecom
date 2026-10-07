import { cn } from '@/lib/utils';
import { formatStatusLabel } from '@/lib/format';

/**
 * One tone table for every status surface in the account area — order rows,
 * order detail, returns, shipments. The strings are the backend's own status
 * values (OrderStatus / ReturnStatus / shipment status); nothing here invents,
 * merges or renames a state, it only decides how one is drawn.
 *
 * Tone is carried by a dot AND a word, never by colour alone, so the state is
 * still readable with colour vision deficiency or in a greyscale screenshot.
 */
type Tone = 'positive' | 'transit' | 'prepare' | 'waiting' | 'negative' | 'neutral';

const TONE_BY_STATUS: Record<string, Tone> = {
  // order
  pending: 'waiting',
  confirmed: 'prepare',
  processing: 'prepare',
  packed: 'prepare',
  ready_to_ship: 'prepare',
  shipped: 'transit',
  out_for_delivery: 'transit',
  delivered: 'positive',
  completed: 'positive',
  cancelled: 'negative',
  failed: 'negative',
  refunded: 'neutral',
  partially_returned: 'neutral',
  partially_refunded: 'neutral',
  // returns
  requested: 'waiting',
  approved: 'prepare',
  rejected: 'negative',
  picked_up: 'transit',
  received: 'transit',
  // shipment
  label_generated: 'prepare',
  in_transit: 'transit',
  rto: 'negative',
};

const DOT_CLASS: Record<Tone, string> = {
  positive: 'bg-forest-600',
  transit: 'bg-sky-600',
  prepare: 'bg-joy-600',
  waiting: 'bg-sunrise-600',
  negative: 'bg-ember-600',
  neutral: 'bg-muted-foreground',
};

const TEXT_CLASS: Record<Tone, string> = {
  positive: 'text-forest-700',
  transit: 'text-sky-700',
  prepare: 'text-joy-700',
  waiting: 'text-sunrise-700',
  negative: 'text-ember-700',
  neutral: 'text-muted-foreground',
};

export function statusTone(status: string | null | undefined): Tone {
  if (!status) return 'neutral';
  return TONE_BY_STATUS[String(status).toLowerCase()] ?? 'neutral';
}

interface StatusProps {
  status: string | null | undefined;
  /** Override the rendered words; the tone still comes from `status`. */
  label?: string;
  className?: string;
}

/**
 * Inline status — a dot and a word, no pill, no filled background. Used in
 * dense lists where a row of coloured chips would shout over the thing the
 * customer actually scans for (order number and amount).
 */
export function StatusText({ status, label, className }: StatusProps) {
  const tone = statusTone(status);
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)}>
      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT_CLASS[tone])} aria-hidden />
      <span className={cn('truncate text-xs font-medium', TEXT_CLASS[tone])}>
        {label ?? formatStatusLabel(status)}
      </span>
    </span>
  );
}

/**
 * Tinted with an alpha of the scale's own 600, not a `-50` step: only `joy`
 * is published as a full 50-900 scale (`scaleColors` in the shared tailwind
 * config emits 500/600/700 and nothing else), and an alpha tint is the one
 * form that stays legible on both the cream page and the dark theme without
 * a second table.
 */
const PILL_CLASS: Record<Tone, string> = {
  positive: 'bg-forest-600/10 text-forest-700 ring-forest-600/20',
  transit: 'bg-sky-600/10 text-sky-700 ring-sky-600/20',
  prepare: 'bg-joy-600/10 text-joy-700 ring-joy-600/20',
  waiting: 'bg-sunrise-600/15 text-sunrise-700 ring-sunrise-600/25',
  negative: 'bg-ember-600/10 text-ember-700 ring-ember-600/20',
  neutral: 'bg-muted text-muted-foreground ring-border',
};

/**
 * The one place a status gets a filled chip: the order/return detail header,
 * where it is the headline fact rather than one column among many.
 */
export function StatusPill({ status, label, className }: StatusProps) {
  const tone = statusTone(status);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
        PILL_CLASS[tone],
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', DOT_CLASS[tone])} aria-hidden />
      {label ?? formatStatusLabel(status)}
    </span>
  );
}
