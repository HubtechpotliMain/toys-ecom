import {
  DEFAULT_CUSTOMER_MESSAGES,
  UNDO_WINDOW_MS,
  changesStatus,
  isManualShipmentStatus,
  validateRecord,
  type ManualShipmentStatus,
} from '@repo/types';
import type { CourierOrderTarget } from '../courier/courier-order-effect';
import { courierOrderTarget } from '../courier/courier-order-effect';

/**
 * Pure rules for manual shipments that sit on top of the shared state machine
 * (@repo/types manual-shipment/machine): sequencing several events in one
 * submit, the order effect of each status, notification kinds, what an undo or
 * correction restores, and the undo window. No I/O, so every rule is testable.
 */

export const MANUAL_EVENT_CODE_PREFIX = 'MANUAL_';
export const CORRECTION_CODE = 'MANUAL_CORRECTION';

export interface EventDraft {
  status: ManualShipmentStatus;
  occurredAt: Date;
  location?: string | null;
  customerMessage?: string | null;
  internalNote?: string | null;
  notifyCustomer?: boolean;
  ndrReason?: string | null;
  deliveryConfirmed?: boolean;
}

export interface PlannedEvent extends EventDraft {
  from: ManualShipmentStatus;
  /** False for a repeated IN_TRANSIT (location update). */
  statusChanges: boolean;
  customerMessage: string;
  notify: NotificationKind | null;
}

export type Planned = { ok: true; events: PlannedEvent[]; finalStatus: ManualShipmentStatus } | { ok: false; index: number; code: string; message: string };

export type NotificationKind = 'shipped' | 'out_for_delivery' | 'delivery_failed' | 'delivered' | 'on_hold';

/** Customer notification for reaching `status`; null when the step is not announced. */
export function notificationKindFor(status: ManualShipmentStatus): NotificationKind | null {
  switch (status) {
    case 'PICKED_UP':
    case 'IN_TRANSIT':
      return 'shipped';
    case 'OUT_FOR_DELIVERY':
      return 'out_for_delivery';
    case 'NDR':
      return 'delivery_failed';
    case 'DELIVERED':
      return 'delivered';
    default:
      return null;
  }
}

/**
 * Validates events in order, each against the status the previous one left
 * (the "Already shipped?" go-live path records several at once). Decides per
 * event whether the customer is told: by default only when the customer-visible
 * notification kind changes; "Notify customer" can force or suppress it.
 */
export function planEvents(
  current: ManualShipmentStatus,
  previousOccurredAt: Date | null,
  drafts: EventDraft[],
  now: Date,
  lastNotifiedKind: NotificationKind | null,
): Planned {
  let status = current;
  let prev = previousOccurredAt;
  let lastKind = lastNotifiedKind;
  const events: PlannedEvent[] = [];
  for (let i = 0; i < drafts.length; i++) {
    const d = drafts[i]!;
    const verdict = validateRecord(status, d.status, {
      ndrReason: d.ndrReason,
      deliveryConfirmed: d.deliveryConfirmed,
      customerMessage: d.customerMessage,
      location: d.location,
      occurredAt: d.occurredAt,
      previousOccurredAt: prev,
      now,
    });
    if (!verdict.ok) return { ok: false, index: i, code: verdict.code, message: verdict.message };
    const kind = notificationKindFor(d.status);
    const defaultNotify = kind !== null && kind !== lastKind;
    const notify = kind && (d.notifyCustomer ?? defaultNotify) ? kind : null;
    if (notify) lastKind = notify;
    events.push({
      ...d,
      from: status,
      statusChanges: changesStatus(status, d.status),
      customerMessage: (d.customerMessage ?? '').trim() || DEFAULT_CUSTOMER_MESSAGES[d.status],
      notify,
    });
    status = d.status;
    prev = d.occurredAt;
  }
  return { ok: true, events, finalStatus: status };
}

/** The order a manual shipment status implies; BOOKED and a cancelled booking keep the order pre-dispatch. */
export function orderTargetFor(status: ManualShipmentStatus): CourierOrderTarget | null {
  if (status === 'BOOKED') return { orderStatus: 'ready_to_ship', fulfillmentStatus: 'packed' };
  if (status === 'CANCELLED') return { orderStatus: 'packed', fulfillmentStatus: 'packed' };
  const effect = courierOrderTarget(status);
  return effect ? { orderStatus: effect.orderStatus, fulfillmentStatus: effect.fulfillmentStatus } : null;
}

/** A stored manual event, as read back for recompute/undo. */
export interface StoredEvent {
  id: string;
  providerCode: string;
  normalizedStatus: string | null;
  occurredAt: Date;
  createdAt: Date;
  location?: string | null;
  rawPayload: unknown;
}

export interface ManualPayload {
  source?: string;
  adminId?: string;
  customerMessage?: string;
  internalNote?: string;
  ndrReason?: string;
  notify?: boolean;
  /** On a correction: the event it voids, and why. */
  correctsEventId?: string;
  reason?: string;
  kind?: 'undo' | 'correction';
}

export const payloadOf = (e: StoredEvent): ManualPayload => (e.rawPayload && typeof e.rawPayload === 'object' ? (e.rawPayload as ManualPayload) : {});

/** Events still in force: corrections are not status events, and every event a correction voids is out. */
export function effectiveEvents(events: StoredEvent[]): StoredEvent[] {
  const voided = new Set(events.filter((e) => e.providerCode === CORRECTION_CODE).map((e) => payloadOf(e).correctsEventId));
  return events
    .filter((e) => e.providerCode !== CORRECTION_CODE && !voided.has(e.id) && isManualShipmentStatus(e.normalizedStatus))
    .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime() || a.createdAt.getTime() - b.createdAt.getTime());
}

/** The shipment status the effective history implies (BOOKED if only the booking remains). */
export function statusFromHistory(events: StoredEvent[]): ManualShipmentStatus {
  const live = effectiveEvents(events);
  const last = live[live.length - 1];
  return last && isManualShipmentStatus(last.normalizedStatus) ? last.normalizedStatus : 'BOOKED';
}

/** The latest effective event that is not the booking itself — the one an undo or correction can void. */
export function latestCorrectable(events: StoredEvent[]): StoredEvent | null {
  const live = effectiveEvents(events);
  const last = live[live.length - 1];
  // A cancelled booking is closed (its slot may already hold a new booking): re-book instead.
  // RTO_DELIVERED restocked the items, so it is not reversed by an undo either.
  if (!last || last.normalizedStatus === 'BOOKED' || last.normalizedStatus === 'CANCELLED' || last.normalizedStatus === 'RTO_DELIVERED') {
    return null;
  }
  return last;
}

/** May `adminId` undo `event` at `now`? Own event, latest one, within the window. */
export function undoBlocker(
  event: StoredEvent | null,
  target: StoredEvent | null,
  adminId: string,
  now: Date,
): { code: string; message: string } | null {
  if (!event || !target || event.id !== target.id) {
    return { code: 'UNDO_NOT_LATEST', message: 'Only the latest update can be undone. Ask a super admin for a correction.' };
  }
  if (payloadOf(event).adminId !== adminId) {
    return { code: 'UNDO_NOT_OWN', message: 'You can only undo an update you recorded. Ask a super admin for a correction.' };
  }
  if (now.getTime() - event.createdAt.getTime() > UNDO_WINDOW_MS) {
    return { code: 'UNDO_WINDOW_PASSED', message: 'The 10-minute undo window has passed. Ask a super admin for a correction.' };
  }
  return null;
}

/** The id of the event the viewer may still undo, for the admin UI. */
export function undoableEventId(events: StoredEvent[], adminId: string, now: Date): string | null {
  const target = latestCorrectable(events);
  return undoBlocker(target, target, adminId, now) ? null : (target?.id ?? null);
}
