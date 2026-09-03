import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { StatusBadge } from '@/components/status-badge';
import { formatDateTime } from '@/lib/utils';
import type { OrderDetail } from '@/lib/api';

type TimelineEvent = NonNullable<OrderDetail['statusHistory']>[number];

export function OrderTimelineCard({ events }: { events: TimelineEvent[] }) {
  return (
    <Card className="lg:col-span-3">
      <CardHeader>
        <CardTitle className="text-lg">Order Timeline</CardTitle>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">No timeline events yet.</p>
        ) : (
          <ol className="relative space-y-4 border-l border-border pl-6">
            {events.map((event) => (
              <li key={event.id} className="relative">
                <span className="absolute -left-[1.625rem] mt-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={event.toStatus} />
                  {event.actorType ? (
                    <span className="text-xs uppercase text-muted-foreground">{event.actorType}</span>
                  ) : null}
                  <span className="text-xs text-muted-foreground">{formatDateTime(event.createdAt)}</span>
                </div>
                {event.fromStatus && event.fromStatus !== event.toStatus ? (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {event.fromStatus} → {event.toStatus}
                  </p>
                ) : null}
                {event.notes ? <p className="mt-1 text-sm">{event.notes}</p> : null}
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
