'use client';

import { useState } from 'react';
import {
  CircleDot,
  Banknote,
  CreditCard,
  History,
  Package,
  ShieldAlert,
  StickyNote,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@repo/ui/utils';
import { formatDateTime } from '@/lib/utils';
import type { OrderDetail } from '@/lib/api';
import { OrderStatusBadge } from './order-badges';
import { DetailCard } from './order-detail-ui';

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
  return { Icon: CircleDot, ring: 'bg-muted text-muted-foreground ring-black/10' };
}

function actorText(e: TimelineEvent) {
  const who = e.actorType ? (ACTOR_LABEL[e.actorType] ?? e.actorType) : null;
  if (!who) return null;
  return e.actorId && e.actorType === 'admin' ? `${who} · ${e.actorId.slice(0, 8)}` : who;
}

const INITIAL_VISIBLE = 6;

/**
 * Order timeline: newest first, each entry with what happened, who did it, and —
 * for the audited exceptions — the before/after values or the reason given.
 * Long histories show the latest few with a control to reveal the rest.
 * Customer-visible detail never reaches this component: the API withholds
 * internal entries, metadata and actor ids from customers.
 */
export function OrderTimelineCard({ events }: { events: TimelineEvent[] }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? events : events.slice(0, INITIAL_VISIBLE);
  const hidden = events.length - visible.length;
  return (
    <DetailCard
      id="timeline"
      title={`Activity (${events.length})`}
      icon={<History className="h-4 w-4" aria-hidden />}
      action={
        events.length > INITIAL_VISIBLE ? (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            aria-expanded={showAll}
            className="text-xs font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {showAll ? 'Show less' : `Show all ${events.length}`}
          </button>
        ) : null
      }
    >
      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
      ) : (
        <ol className="relative">
          {visible.map((event, i) => {
            const { Icon, ring, tag } = kindOf(event);
            const m = meta(event);
            const statusChanged = event.fromStatus !== event.toStatus;
            const paymentChanged = event.paymentStatusFrom && event.paymentStatusTo && event.paymentStatusFrom !== event.paymentStatusTo;
            const actor = actorText(event);
            const last = i === visible.length - 1;
            return (
              <li key={event.id} className="relative flex gap-3 pb-3 last:pb-0">
                {!last ? <span aria-hidden className="absolute left-[13px] top-7 h-[calc(100%-1.25rem)] w-px bg-border" /> : null}
                <span className={cn('relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1', ring)}>
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {tag ? <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{tag}</span> : null}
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
                  {event.notes ? <p className="mt-0.5 text-[13px] leading-snug">{event.notes}</p> : null}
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
          {hidden > 0 ? (
            <li className="pl-10 text-xs text-muted-foreground">
              {hidden} earlier event{hidden === 1 ? '' : 's'} hidden — use “Show all”.
            </li>
          ) : null}
        </ol>
      )}
    </DetailCard>
  );
}
