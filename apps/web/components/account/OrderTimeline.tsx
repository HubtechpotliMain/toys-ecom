import type { CustomerShipmentEvent, OrderStatusEvent } from '@repo/types';
import { cn } from '@/lib/utils';
import { formatStatusLabel } from '@/lib/format';
import { statusTone } from './ui/status';
import { mergeTimeline, toneStatus } from './order-tracking';

/**
 * Human labels for the states a customer sees on an order. Anything not
 * listed — including every status this map used to silently drop
 * (`packed`, `ready_to_ship`, `out_for_delivery`, `completed`, `failed`,
 * `partially_returned`, `partially_refunded`) — falls through to
 * `formatStatusLabel`, so a new backend state reads as "Out for delivery"
 * rather than `out_for_delivery`.
 */
const STATUS_LABELS: Record<string, string> = {
  pending: 'Order placed',
  confirmed: 'Order confirmed',
  processing: 'Being prepared',
  packed: 'Packed',
  ready_to_ship: 'Ready to ship',
  shipped: 'Shipped',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  completed: 'Completed',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
  failed: 'Payment failed',
};

const DOT: Record<ReturnType<typeof statusTone>, string> = {
  positive: 'bg-forest-600',
  transit: 'bg-sky-600',
  prepare: 'bg-joy-600',
  waiting: 'bg-sunrise-600',
  negative: 'bg-ember-600',
  neutral: 'bg-muted-foreground',
};

interface OrderTimelineProps {
  events: OrderStatusEvent[];
  currentStatus: string;
  /** Courier events (manual or Amazon), merged in by time; same-moment duplicates collapse. */
  shipmentEvents?: CustomerShipmentEvent[] | null;
}

/**
 * Newest first, with a connecting rule so it reads as one history rather
 * than a stack of bullets. The reveal is a CSS keyframe from the shared
 * tailwind config (`animate-rise-in`) and respects `prefers-reduced-motion`;
 * this used to pull in framer-motion through a dynamic import for a single
 * fade, which was the only reason that library loaded on this route.
 */
export function OrderTimeline({ events, currentStatus, shipmentEvents }: OrderTimelineProps) {
  const base =
    events.length > 0
      ? events
      : [
          {
            id: '1',
            fromStatus: null,
            toStatus: currentStatus,
            notes: null,
            createdAt: new Date().toISOString(),
          },
        ];
  const items = mergeTimeline(base, shipmentEvents, (st) => STATUS_LABELS[st] ?? formatStatusLabel(st));

  return (
    <ol
      className="relative animate-rise-in motion-reduce:animate-none"
      aria-label="Order timeline"
      aria-live="polite"
    >
      {items.map((event, i) => {
        const isLatest = i === 0;
        const tone = statusTone(toneStatus(event.status));
        return (
          <li key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
            {/* Connector, drawn between dots and stopped before the last. */}
            {i < items.length - 1 && (
              <span className="absolute left-[3px] top-3 h-full w-px bg-border" aria-hidden />
            )}
            <span
              className={cn(
                'relative z-[1] mt-1.5 h-[7px] w-[7px] shrink-0 rounded-full',
                isLatest ? DOT[tone] : 'bg-border',
                isLatest && 'ring-4',
                isLatest && 'ring-card',
              )}
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <p
                className={
                  isLatest
                    ? 'text-sm font-semibold text-foreground'
                    : 'text-sm font-medium text-muted-foreground'
                }
              >
                {event.label}
              </p>
              {event.notes && (
                <p className="mt-0.5 break-words text-sm text-muted-foreground">{event.notes}</p>
              )}
              <p className="mt-0.5 text-xs text-muted-foreground">
                {new Date(event.at).toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
