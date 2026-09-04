import { format, parseISO } from 'date-fns';

/** Shown wherever a value is genuinely absent — never "₹NaN" or "Invalid Date". */
export const EMPTY_VALUE = '—';

export function formatCurrency(
  amount: string | number | null | undefined,
  currency = 'INR',
): string {
  const value = typeof amount === 'string' ? parseFloat(amount) : amount;
  // A missing or unparseable amount used to render as "₹NaN" on every KPI tile
  // whose endpoint had not answered yet.
  if (value == null || typeof value !== 'number' || !Number.isFinite(value)) return EMPTY_VALUE;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

/** Whole-number display for counts; blank rather than "NaN" when absent. */
export function formatNumber(value: string | number | null | undefined): string {
  const n = typeof value === 'string' ? Number(value) : value;
  if (n == null || typeof n !== 'number' || !Number.isFinite(n)) return EMPTY_VALUE;
  return new Intl.NumberFormat('en-IN').format(n);
}

function safeParse(date: string | null | undefined): Date | null {
  if (!date) return null;
  try {
    const parsed = parseISO(date);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  } catch {
    return null;
  }
}

export function formatDate(date: string | null | undefined): string {
  const parsed = safeParse(date);
  return parsed ? format(parsed, 'dd MMM yyyy') : EMPTY_VALUE;
}

export function formatDateTime(date: string | null | undefined): string {
  const parsed = safeParse(date);
  return parsed ? format(parsed, 'dd MMM yyyy, hh:mm a') : EMPTY_VALUE;
}

export type StatusVariant =
  | 'default'
  | 'secondary'
  | 'destructive'
  | 'outline'
  | 'success'
  | 'warning'
  | 'info'
  | 'danger'
  | 'neutral';

/**
 * Colour for a lifecycle state.
 *
 * Every state used to resolve to the same solid yellow `default`, so a shipped
 * order and a draft product were visually identical in a list. States are now
 * grouped by what an operator needs to notice: green = settled, amber = waiting
 * on someone, blue = in flight, red = failed, grey = inert.
 */
export function getStatusColor(status: string): StatusVariant {
  const map: Record<string, StatusVariant> = {
    // Settled / healthy
    delivered: 'success',
    completed: 'success',
    active: 'success',
    approved: 'success',
    published: 'success',
    paid: 'success',
    succeeded: 'success',
    fulfilled: 'success',
    resolved: 'success',
    passed: 'success',
    enabled: 'success',
    in_stock: 'success',

    // Waiting on an action
    pending: 'warning',
    pending_review: 'warning',
    awaiting_payment: 'warning',
    on_hold: 'warning',
    scheduled: 'warning',
    partial: 'warning',
    low_stock: 'warning',
    requested: 'warning',
    queued: 'warning',

    // In flight
    confirmed: 'info',
    processing: 'info',
    shipped: 'info',
    in_transit: 'info',
    packed: 'info',
    running: 'info',
    in_progress: 'info',
    open: 'info',

    // Failed / negative
    cancelled: 'danger',
    canceled: 'danger',
    refunded: 'danger',
    rejected: 'danger',
    failed: 'danger',
    error: 'danger',
    expired: 'danger',
    out_of_stock: 'danger',
    blocked: 'danger',
    suspended: 'danger',

    // Inert
    draft: 'neutral',
    inactive: 'neutral',
    archived: 'neutral',
    disabled: 'neutral',
    unpublished: 'neutral',
    closed: 'neutral',
    skipped: 'neutral',
  };
  return map[status?.toLowerCase()] ?? 'neutral';
}

export function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}
