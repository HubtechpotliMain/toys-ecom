'use client';

import { AlertTriangle, Banknote, CheckCheck, ClipboardList, PackageCheck, Truck, type LucideIcon } from 'lucide-react';
import { Skeleton } from '@repo/ui/skeleton';
import { cn } from '@repo/ui/utils';
import type { OrdersOverview } from '@/lib/api';
import { formatCurrency, formatNumber } from '@/lib/utils';

export interface CardTarget {
  view: string;
  stage?: string;
}

interface CardDef {
  key: string;
  label: string;
  icon: LucideIcon;
  accent: string;
  target: CardTarget;
  value: (c: OrdersOverview['cards']) => string;
  hint: (c: OrdersOverview['cards']) => string;
}

const CARDS: CardDef[] = [
  {
    key: 'toProcess',
    label: 'Confirmed to process',
    icon: ClipboardList,
    accent: 'text-blue-700 dark:text-blue-300',
    target: { view: 'queue', stage: 'to_process' },
    value: (c) => formatNumber(c.toProcess.count),
    hint: (c) => `${formatCurrency(c.toProcess.value)} · ${formatNumber(c.processing.count)} in packing`,
  },
  {
    key: 'readyToShip',
    label: 'Ready to ship',
    icon: PackageCheck,
    accent: 'text-indigo-700 dark:text-indigo-300',
    target: { view: 'queue', stage: 'ready_to_ship' },
    value: (c) => formatNumber(c.readyToShip.count),
    hint: (c) => formatCurrency(c.readyToShip.value),
  },
  {
    key: 'inTransit',
    label: 'In transit',
    icon: Truck,
    accent: 'text-teal-700 dark:text-teal-300',
    target: { view: 'in_transit' },
    value: (c) => formatNumber(c.inTransit.count),
    hint: (c) => formatCurrency(c.inTransit.value),
  },
  {
    key: 'deliveredToday',
    label: 'Delivered today',
    icon: CheckCheck,
    accent: 'text-emerald-700 dark:text-emerald-300',
    target: { view: 'delivered_today' },
    value: (c) => formatNumber(c.deliveredToday.count),
    hint: (c) => trend(c.deliveredToday.count, c.deliveredToday.previous, 'yesterday'),
  },
  {
    key: 'paymentIssues',
    label: 'Payment issues',
    icon: AlertTriangle,
    accent: 'text-amber-700 dark:text-amber-300',
    target: { view: 'payment_issues' },
    value: (c) => formatNumber(c.paymentIssues.count),
    hint: (c) => `${formatCurrency(c.paymentIssues.value)} not verified`,
  },
  {
    key: 'codToCollect',
    label: 'COD to collect',
    icon: Banknote,
    accent: 'text-foreground',
    target: { view: 'cod_to_collect' },
    value: (c) => formatCurrency(c.codToCollect.value),
    hint: (c) => `${formatNumber(c.codToCollect.count)} orders · expected, not received`,
  },
];

export function trend(now: number, before: number, label: string) {
  if (now === before) return `Same as ${label}`;
  const diff = now - before;
  return `${diff > 0 ? '▲' : '▼'} ${Math.abs(diff)} vs ${label}`;
}

/**
 * Operational cards. Every figure comes from GET /admin/orders/overview,
 * computed server-side from verified payment evidence; clicking a card opens
 * the matching filtered list. Money "to collect" is expected COD, never revenue.
 */
export function OrdersOverviewCards({
  data,
  loading,
  error,
  onRetry,
  active,
  onSelect,
}: {
  data?: OrdersOverview;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  active: CardTarget;
  onSelect: (target: CardTarget) => void;
}) {
  if (error) {
    return (
      <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
        <span>Order summary could not be loaded. The list below is unaffected.</span>
        <button type="button" onClick={onRetry} className="font-semibold underline underline-offset-2">
          Retry
        </button>
      </div>
    );
  }

  const c = data?.cards;
  return (
    <section aria-label="Order summary" className="mb-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {CARDS.map((card) => {
          const selected = active.view === card.target.view && (active.stage ?? '') === (card.target.stage ?? '');
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => onSelect(card.target)}
              aria-pressed={selected}
              className={cn(
                'min-w-0 rounded-[12px] border bg-card p-3.5 text-left shadow-soft transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-4',
                selected ? 'border-primary ring-1 ring-primary' : 'border-black/[0.06]',
              )}
            >
              <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <card.icon className={cn('h-3.5 w-3.5 shrink-0', card.accent)} aria-hidden />
                <span className="truncate">{card.label}</span>
              </span>
              {loading || !c ? (
                <>
                  <Skeleton className="mt-2.5 h-7 w-16" />
                  <Skeleton className="mt-2 h-3 w-24" />
                </>
              ) : (
                <>
                  <span className="mt-1.5 block truncate text-2xl font-bold tabular-nums leading-tight tracking-tight">
                    {card.value(c)}
                  </span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">{card.hint(c)}</span>
                </>
              )}
            </button>
          );
        })}
      </div>
      {c ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Prepaid collected today (verified captures): <span className="font-medium text-foreground tabular-nums">{formatCurrency(c.prepaidCollected.today)}</span>
          {' · '}
          yesterday {formatCurrency(c.prepaidCollected.yesterday)}
          {c.codCollected ? (
            <>
              {' · '}COD recorded as received today:{' '}
              <span className="font-medium text-foreground tabular-nums">{formatCurrency(c.codCollected.today)}</span>
            </>
          ) : null}
          {c.codToCollect.deliveredUnrecordedCount > 0 ? (
            <>
              {' · '}
              {formatNumber(c.codToCollect.deliveredUnrecordedCount)} delivered COD orders ({formatCurrency(c.codToCollect.deliveredUnrecordedValue)}) have no recorded remittance
            </>
          ) : null}
          {' · '}Day boundary: 00:00 IST
        </p>
      ) : null}
    </section>
  );
}

