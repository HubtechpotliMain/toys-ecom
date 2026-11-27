import { ADMIN_LABELS, type ManualShipmentStatus } from '@repo/types';
import type { ManualShipment, ManualShipmentEvent } from '@/lib/api/manual-shipping';

/** Pure helpers for the Shipping card and its dialogs (tested without a DOM). */

export const MAIN_STEPS: ManualShipmentStatus[] = ['BOOKED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const RANK: Partial<Record<ManualShipmentStatus, number>> = { BOOKED: 0, PICKED_UP: 1, IN_TRANSIT: 2, OUT_FOR_DELIVERY: 3, DELIVERED: 4, NDR: 3 };

export interface StepView {
  status: ManualShipmentStatus;
  label: string;
  state: 'done' | 'current' | 'upcoming';
  at: string | null;
}

export interface StepperView {
  steps: StepView[];
  /** Delivery failed / returning: drawn as a red or amber branch off the main line. */
  exception: { tone: 'danger' | 'warning'; label: string; at: string | null } | null;
}

const liveEvents = (events: ManualShipmentEvent[]) => events.filter((e) => e.status && !e.voided && !e.correction);

export function buildStepper(shipment: Pick<ManualShipment, 'status' | 'events'>): StepperView {
  const events = liveEvents(shipment.events);
  const lastAt = (s: ManualShipmentStatus) => [...events].reverse().find((e) => e.status === s)?.occurredAt ?? null;
  const status = shipment.status;
  const rto = status.startsWith('RTO_');
  const reached = rto ? Math.max(1, ...events.map((e) => RANK[e.status as ManualShipmentStatus] ?? 0).filter((r) => r < 4)) : (RANK[status] ?? 0);
  const steps = MAIN_STEPS.map((s, i): StepView => ({
    status: s,
    label: ADMIN_LABELS[s],
    state: i < reached || (i === reached && status === 'DELIVERED') ? 'done' : i === reached && status !== 'NDR' ? 'current' : 'upcoming',
    at: i <= reached ? lastAt(s) : null,
  }));
  if (status === 'NDR') steps[3] = { ...steps[3]!, state: 'upcoming', at: null };
  const exception =
    status === 'NDR'
      ? { tone: 'danger' as const, label: ADMIN_LABELS.NDR, at: lastAt('NDR') }
      : rto
        ? { tone: 'warning' as const, label: ADMIN_LABELS[status], at: lastAt(status) }
        : null;
  return { steps, exception };
}

/** Quick picks for "booked at" / "occurred at", in India time. */
export function quickTimes(now: Date): Array<{ label: string; iso: string }> {
  const istDay = (offsetDays: number) => {
    const d = new Date(now.getTime() + 5.5 * 3600_000 + offsetDays * 86_400_000);
    return d.toISOString().slice(0, 10);
  };
  return [
    { label: 'Now', iso: now.toISOString() },
    { label: 'Today 10 AM', iso: new Date(`${istDay(0)}T10:00:00+05:30`).toISOString() },
    { label: 'Yesterday', iso: new Date(`${istDay(-1)}T18:00:00+05:30`).toISOString() },
  ].filter((c) => new Date(c.iso).getTime() <= now.getTime() + 5 * 60_000);
}

/** <input type="datetime-local"> value (browser local time) ⇄ ISO. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const LAST_PARTNER_KEY = 'kj.manualShipping.lastPartner';

export function lastPartner(storage: Pick<Storage, 'getItem'> | null | undefined): string | null {
  try {
    return storage?.getItem(LAST_PARTNER_KEY) ?? null;
  } catch {
    return null;
  }
}

export function rememberPartner(storage: Pick<Storage, 'setItem'> | null | undefined, key: string) {
  try {
    storage?.setItem(LAST_PARTNER_KEY, key);
  } catch {
    /* private mode */
  }
}

/** "₹1,299" for the COD banner and declared value. */
export const rupees = (n: number) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n)}`;

export const istDateTime = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(iso))
    : '';
