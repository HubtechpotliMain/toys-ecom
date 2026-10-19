/**
 * The order progress tracker: where an order is on its journey, and when it got
 * there. Pure, so the rules are testable without rendering.
 *
 * The journey is Placed → Confirmed → Packed → Shipped → Out for delivery →
 * Delivered. Timestamps come from the order's status history (the first time
 * each stage was reached), never invented. Orders that left the journey
 * (cancelled, refunded, payment failed, returned, undeliverable) end in an
 * explicit exception node instead of pretending to be mid-journey.
 */

export type StepState = 'done' | 'current' | 'upcoming' | 'failed' | 'warning';

export interface ProgressStep {
  key: string;
  label: string;
  state: StepState;
  /** ISO timestamp the stage was first reached, when known. */
  at: string | null;
  /** One short line under the label, e.g. "Packing in progress". */
  hint?: string;
}

export interface ProgressEvent {
  toStatus: string;
  createdAt: string;
}

const STAGES = [
  { key: 'placed', label: 'Placed', rank: 0 },
  { key: 'confirmed', label: 'Confirmed', rank: 1 },
  { key: 'packed', label: 'Packed', rank: 2 },
  { key: 'shipped', label: 'Shipped', rank: 3 },
  { key: 'out_for_delivery', label: 'Out for delivery', rank: 4 },
  { key: 'delivered', label: 'Delivered', rank: 5 },
] as const;

/** How far along the journey a status means the order has got. */
const STATUS_RANK: Record<string, number> = {
  pending: 0,
  failed: 0,
  confirmed: 1,
  processing: 1,
  packed: 2,
  ready_to_ship: 2,
  shipped: 3,
  out_for_delivery: 4,
  delivered: 5,
  completed: 5,
  partially_returned: 3,
  partially_refunded: 5,
};

/** The stage whose entry each status marks (for timestamps). */
const STAGE_FOR_STATUS: Record<string, string> = {
  confirmed: 'confirmed',
  packed: 'packed',
  ready_to_ship: 'packed',
  shipped: 'shipped',
  out_for_delivery: 'out_for_delivery',
  delivered: 'delivered',
  completed: 'delivered',
};

const HINT_WHEN_NEXT: Record<string, Record<string, string>> = {
  confirmed: { packed: 'Awaiting packing' },
  processing: { packed: 'Packing in progress' },
  packed: { shipped: 'Awaiting courier pickup' },
  ready_to_ship: { shipped: 'Awaiting courier pickup' },
  shipped: { out_for_delivery: 'With the courier' },
  out_for_delivery: { delivered: 'Arriving today' },
};

const RTO_LABEL: Record<string, string> = {
  ndr: 'Delivery attempt failed',
  rto_initiated: 'Return to origin started',
  rto_in_transit: 'Returning to origin',
  rto_delivered: 'Returned to origin',
};

export function buildOrderProgress(input: {
  status: string;
  createdAt: string;
  /** Status history in any order. */
  history: ProgressEvent[];
  shipmentStatus?: string | null;
}): ProgressStep[] {
  const { status, createdAt, history, shipmentStatus } = input;

  // Earliest time each stage was reached.
  const reachedAt = new Map<string, string>([['placed', createdAt]]);
  const ordered = [...history].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const e of ordered) {
    const stage = STAGE_FOR_STATUS[e.toStatus];
    if (stage && !reachedAt.has(stage)) reachedAt.set(stage, e.createdAt);
  }

  const terminal = ['cancelled', 'refunded', 'failed'].includes(status);
  // For an order that left the journey, "how far it got" comes from its history.
  const maxHistoryRank = ordered.reduce((max, e) => Math.max(max, STATUS_RANK[e.toStatus] ?? 0), 0);
  const rank = terminal ? maxHistoryRank : (STATUS_RANK[status] ?? 0);
  const atRank = (stageRank: number) => stageRank <= rank;

  const firstPending = STAGES.find((s) => !atRank(s.rank));
  const steps: ProgressStep[] = STAGES.map((s) => {
    const done = atRank(s.rank);
    const isCurrent = !terminal && !done && firstPending?.key === s.key;
    return {
      key: s.key,
      label: s.label,
      state: done ? 'done' : isCurrent ? 'current' : 'upcoming',
      at: done ? (reachedAt.get(s.key) ?? null) : null,
      hint: isCurrent ? HINT_WHEN_NEXT[status]?.[s.key] : undefined,
    };
  });

  const eventAt = (to: string) => ordered.find((e) => e.toStatus === to)?.createdAt ?? null;

  if (status === 'cancelled') return trim(steps, rank, { key: 'cancelled', label: 'Cancelled', state: 'failed', at: eventAt('cancelled') });
  if (status === 'refunded') return trim(steps, rank, { key: 'refunded', label: 'Refunded', state: 'failed', at: eventAt('refunded') });
  if (status === 'failed') return trim(steps, rank, { key: 'payment_failed', label: 'Payment failed', state: 'failed', at: eventAt('failed') });
  if (status === 'partially_returned') {
    return trim(steps, rank, { key: 'returned', label: 'Returned to origin', state: 'warning', at: eventAt('partially_returned') });
  }
  if (status === 'partially_refunded') {
    return [...steps, { key: 'partially_refunded', label: 'Partially refunded', state: 'warning', at: eventAt('partially_refunded') }];
  }

  // A live shipment the courier cannot deliver: flag it on the journey.
  if (shipmentStatus && RTO_LABEL[shipmentStatus] && status !== 'delivered' && status !== 'completed') {
    return trim(steps, rank, {
      key: 'courier_exception',
      label: RTO_LABEL[shipmentStatus]!,
      state: 'warning',
      at: null,
      hint: 'Needs attention',
    });
  }
  return steps;
}

/** Keep the stages reached, then the exception node (an off-journey order has no "upcoming" stages). */
function trim(steps: ProgressStep[], rank: number, exception: ProgressStep): ProgressStep[] {
  const reached = steps.filter((s) => s.state === 'done');
  const kept = reached.length ? reached : steps.slice(0, 1).map((s) => ({ ...s, state: 'done' as const }));
  void rank;
  return [...kept, exception];
}
