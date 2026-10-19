import {
  AlertTriangle,
  Banknote,
  CreditCard,
  Package,
  ShieldAlert,
  StickyNote,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { cn } from '@repo/ui/utils';
import { formatDateTime } from '@/lib/utils';
import type { OrderDetail } from '@/lib/api';
import { OrderStatusBadge } from './order-badges';

type TimelineEvent = NonNullable<OrderDetail['statusHistory']>[number];

const ACTOR_LABEL: Record<string, string> = {
  admin: 'Admin',
  customer: 'Customer',
  system: 'System',
  webhook: 'Courier / gateway',
};

type Meta = Record<string, unknown>;
const meta = (e: TimelineEvent): Meta => (e.metadata && typeof e.metadata === 'object' ? e.metadata : {});
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v));

interface PackageSnapshot {
  weightGrams?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
}

function fmtPackage(p: PackageSnapshot | undefined) {
  if (!p) return '—';
  const kg = p.weightGrams == null ? '—' : `${(num(p.weightGrams) / 1000).toFixed(3)} kg`;
  const dims = [p.lengthCm, p.widthCm, p.heightCm].map((v) => (v == null ? '—' : num(v))).join(' × ');
  return `${kg}, ${dims} cm`;
}

/** Which icon/colour tells the reader what kind of event this was. */
function kindOf(e: TimelineEvent): { Icon: LucideIcon; ring: string; tag?: string } {
  const source = String(meta(e).source ?? '');
  if (source === 'manual_override') return { Icon: ShieldAlert, ring: 'bg-amber-100 text-amber-800 ring-amber-300', tag: 'Manual override' };
  if (source === 'cod_collection') return { Icon: Banknote, ring: 'bg-teal-100 text-teal-800 ring-teal-300', tag: 'COD collection' };
  if (source === 'package_edit') return { Icon: Package, ring: 'bg-violet-100 text-violet-800 ring-violet-300', tag: 'Package' };
  if (e.eventType === 'payment') return { Icon: CreditCard, ring: 'bg-emerald-100 text-emerald-800 ring-emerald-300', tag: 'Payment' };
  if (e.eventType === 'fulfillment') return { Icon: Truck, ring: 'bg-blue-100 text-blue-800 ring-blue-300', tag: 'Fulfillment' };
  if (e.eventType === 'note') return { Icon: StickyNote, ring: 'bg-muted text-muted-foreground ring-black/10', tag: 'Note' };
  return { Icon: AlertTriangle, ring: 'bg-muted text-muted-foreground ring-black/10' };
}

function actorText(e: TimelineEvent) {
  const who = e.actorType ? (ACTOR_LABEL[e.actorType] ?? e.actorType) : null;
  if (!who) return null;
  return e.actorId && e.actorType === 'admin' ? `${who} · ${e.actorId.slice(0, 8)}` : who;
}

/**
 * Order timeline: newest first, each entry with what happened, who did it, and —
 * for the audited exceptions — the before/after values or the reason given.
 * Customer-visible detail never reaches this component: the API withholds
 * internal entries, metadata and actor ids from customers.
 */
export function OrderTimelineCard({ events }: { events: TimelineEvent[] }) {
  return (
    <Card className="lg:col-span-3">
      <CardHeader>
        <CardTitle className="text-lg">Order timeline</CardTitle>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">No timeline events yet.</p>
        ) : (
          <ol className="space-y-4">
            {events.map((event) => {
              const { Icon, ring, tag } = kindOf(event);
              const m = meta(event);
              const statusChanged = event.fromStatus !== event.toStatus;
              const paymentChanged = event.paymentStatusFrom && event.paymentStatusTo && event.paymentStatusFrom !== event.paymentStatusTo;
              const actor = actorText(event);
              return (
                <li key={event.id} className="flex gap-3">
                  <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1', ring)}>
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {tag ? <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tag}</span> : null}
                      {statusChanged ? <OrderStatusBadge status={event.toStatus} /> : null}
                      {paymentChanged ? (
                        <span className="text-xs text-muted-foreground">
                          Payment {event.paymentStatusFrom} → <span className="font-semibold text-foreground">{event.paymentStatusTo}</span>
                        </span>
                      ) : null}
                      <time className="text-xs text-muted-foreground" dateTime={event.createdAt}>
                        {formatDateTime(event.createdAt)}
                      </time>
                      {actor ? <span className="text-xs text-muted-foreground">· {actor}</span> : null}
                    </div>
                    {statusChanged && event.fromStatus ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {event.fromStatus.replace(/_/g, ' ')} → {event.toStatus.replace(/_/g, ' ')}
                      </p>
                    ) : null}
                    {event.notes ? <p className="mt-1 text-sm">{event.notes}</p> : null}
                    {m.source === 'package_edit' && m.previous ? (
                      <p className="mt-1 rounded-md bg-muted px-2.5 py-1.5 text-xs">
                        <span className="text-muted-foreground">Was</span> {fmtPackage(m.previous as PackageSnapshot)}{' '}
                        <span className="text-muted-foreground">→ now</span> {fmtPackage(m.next as PackageSnapshot)}
                        {m.reason ? <span className="block text-muted-foreground">Reason: {String(m.reason)}</span> : null}
                      </p>
                    ) : null}
                    {m.source === 'cod_collection' ? (
                      <p className="mt-1 rounded-md bg-muted px-2.5 py-1.5 text-xs">
                        Ref <span className="font-mono">{String(m.reference ?? '')}</span> · received {String(m.collectedOn ?? '')}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
