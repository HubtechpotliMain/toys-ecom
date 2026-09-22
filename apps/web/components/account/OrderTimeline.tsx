import type { OrderStatusEvent } from '@repo/types';
import { cn } from '@/lib/utils';

const STATUS_LABELS: Record<string, string> = {
  pending: 'Order placed',
  confirmed: 'Confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

interface OrderTimelineProps {
  events: OrderStatusEvent[];
  currentStatus: string;
}

export function OrderTimeline({ events, currentStatus }: OrderTimelineProps) {
  const items =
    events.length > 0
      ? events
      : [{ id: '1', fromStatus: null, toStatus: currentStatus, notes: null, createdAt: new Date().toISOString() }];

  return (
    <ol className="space-y-4" aria-label="Order timeline">
      {items.map((event, i) => (
        <li key={event.id} className="flex gap-3">
          <span
            className={cn(
              'mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full',
              i === 0 ? 'bg-spark-500' : 'bg-muted',
            )}
            aria-hidden
          />
          <div>
            <p className="font-medium">{STATUS_LABELS[event.toStatus] ?? event.toStatus}</p>
            {event.notes && <p className="text-sm text-muted-foreground">{event.notes}</p>}
            <p className="text-xs text-muted-foreground">
              {new Date(event.createdAt).toLocaleString('en-IN')}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
