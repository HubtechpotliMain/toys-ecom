/**
 * Delivery-ETA normalization and validation.
 *
 * Pure and dependency-free so every branch is unit-testable without the Nest
 * container. Nothing here ever invents a date: a value that cannot be trusted
 * comes back as `null` and the caller shows an honest empty state.
 */

/** Widest believable domestic ETA. Anything beyond this is provider noise. */
export const MAX_ETA_DAYS = 21;

export type EtaSource = 'shiprocket_etd' | 'shiprocket_days' | 'configured_sla';

export interface NormalizedEta {
  /** `YYYY-MM-DD` in IST. */
  date: string;
  days: number;
  source: EtaSource;
}

/** `YYYY-MM-DD` for "today" in Asia/Kolkata, independent of server timezone. */
export function istToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Whole days between two `YYYY-MM-DD` calendar dates (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/**
 * Add calendar days to the IST current date.
 *
 * `days` is coerced with `Number()` before the arithmetic. It previously went
 * straight into `Date.UTC(y, m, day + days)`, and because Shiprocket returns
 * `estimated_delivery_days` as a STRING, `29 + "3"` evaluated to the string
 * "293" — i.e. the 293rd day of the month — which rendered as a delivery date
 * roughly nine months in the future ("Sun, 20 Jun"). A non-finite value is
 * rejected outright rather than silently treated as zero.
 */
export function addDaysIst(days: number | string, now: Date = new Date()): string | null {
  const n = Number(days);
  if (!Number.isFinite(n) || n < 0) return null;
  const today = istToday(now);
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  const shifted = new Date(Date.UTC(y, m - 1, d + Math.round(n)));
  return shifted.toISOString().slice(0, 10);
}

/**
 * Pull a calendar date out of whatever Shiprocket put in `etd`.
 *
 * The serviceability API is not consistent about this field across couriers and
 * account types: it has been observed as `2026-10-02`, `2026-10-02 18:30:00`
 * and `Oct 2, 2026`. Anything else returns null — a date we cannot parse is not
 * a date we are willing to promise a customer.
 */
export function parseShiprocketEtd(etd: unknown): string | null {
  if (typeof etd !== 'string') return null;
  const raw = etd.trim();
  if (!raw) return null;

  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // "Oct 2, 2026" / "2 Oct 2026" / "Oct 02 2026"
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const named =
    raw.match(/^([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})$/) ??
    raw.match(/^(\d{1,2})\s+([A-Za-z]{3,})\.?,?\s+(\d{4})$/);
  if (named) {
    const monthToken = /^\d/.test(named[1]!) ? named[2]! : named[1]!;
    const dayToken = /^\d/.test(named[1]!) ? named[1]! : named[2]!;
    const monthIdx = MONTHS.indexOf(monthToken.slice(0, 3).toLowerCase());
    if (monthIdx < 0) return null;
    const year = Number(named[3]);
    const day = Number(dayToken);
    if (!Number.isFinite(year) || day < 1 || day > 31) return null;
    return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  return null;
}

/**
 * Accept a candidate delivery date only if it is genuinely in the future and
 * inside a believable window.
 *
 * A past ETA is treated as invalid provider data and discarded — never shifted
 * forward into the next year to make it look plausible, because that hides the
 * defect instead of surfacing it. The caller is expected to log the rejection.
 */
export function isUsableEta(date: string | null, now: Date = new Date()): boolean {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const delta = daysBetween(istToday(now), date);
  return Number.isFinite(delta) && delta >= 0 && delta <= MAX_ETA_DAYS;
}

export interface EtaCandidate {
  /** Raw `etd` string from Shiprocket, if any. */
  etd?: unknown;
  /** Raw `estimated_delivery_days`, which Shiprocket may send as a string. */
  estimatedDays?: unknown;
  /** Configured fallback SLA in days, used only when the provider gives nothing. */
  slaDays?: number | null;
}

/**
 * Resolve one trustworthy ETA, in precedence order:
 *
 *   1. Shiprocket's own ETD date
 *   2. Shiprocket's day count, applied to today
 *   3. The store's configured SLA
 *
 * Every candidate must pass `isUsableEta`. If none does, the result is null and
 * the storefront shows "delivery estimate pending" rather than a fabricated
 * date. `rejected` lists what was thrown away so the caller can log it.
 */
export function resolveEta(candidate: EtaCandidate, now: Date = new Date()): {
  eta: NormalizedEta | null;
  rejected: string[];
} {
  const rejected: string[] = [];
  const today = istToday(now);

  const fromEtd = parseShiprocketEtd(candidate.etd);
  if (fromEtd) {
    if (isUsableEta(fromEtd, now)) {
      return { eta: { date: fromEtd, days: daysBetween(today, fromEtd), source: 'shiprocket_etd' }, rejected };
    }
    rejected.push(`etd=${fromEtd} outside 0..${MAX_ETA_DAYS}d window`);
  } else if (candidate.etd != null && candidate.etd !== '') {
    rejected.push(`etd=${String(candidate.etd)} unparseable`);
  }

  if (candidate.estimatedDays != null && candidate.estimatedDays !== '') {
    const days = Number(candidate.estimatedDays);
    const date = addDaysIst(days, now);
    if (date && isUsableEta(date, now)) {
      return { eta: { date, days: Math.round(days), source: 'shiprocket_days' }, rejected };
    }
    rejected.push(`estimated_delivery_days=${String(candidate.estimatedDays)} unusable`);
  }

  if (candidate.slaDays != null) {
    const date = addDaysIst(candidate.slaDays, now);
    if (date && isUsableEta(date, now)) {
      return { eta: { date, days: Math.round(Number(candidate.slaDays)), source: 'configured_sla' }, rejected };
    }
    rejected.push(`sla=${String(candidate.slaDays)} unusable`);
  }

  return { eta: null, rejected };
}
