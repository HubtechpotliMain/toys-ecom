/**
 * Manual courier shipments: the one table-driven definition of what staff may
 * record, in what order, with which fields, and how each step reads to a
 * customer.
 *
 * "Manual" means the parcel was booked by hand on the courier's own seller
 * panel (Amazon Shipping, Delhivery, …) and every status is typed in by an
 * administrator. There is no feed to reorder events, so unlike the automated
 * providers (courier-status.ts canAdvanceStatus, a pure forward rank) this
 * machine allows the one legitimate loop a human records: a failed delivery
 * attempt (NDR) followed by a re-attempt. Everything else only moves forward;
 * a mistake is fixed by Undo or a super-admin Correction, never by editing.
 *
 * Pure: no I/O, no clock unless one is passed in. The API is authoritative and
 * always re-validates; the admin UI uses this only to draw buttons and fields.
 */

export const MANUAL_SHIPMENT_STATUSES = [
  'BOOKED',
  'PICKED_UP',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'NDR',
  'DELIVERED',
  'RTO_INITIATED',
  'RTO_IN_TRANSIT',
  'RTO_DELIVERED',
  'CANCELLED',
] as const;
export type ManualShipmentStatus = (typeof MANUAL_SHIPMENT_STATUSES)[number];

/** from → statuses an administrator may record next. A same-status entry is a location update. */
export const MANUAL_TRANSITIONS: Readonly<Record<ManualShipmentStatus, readonly ManualShipmentStatus[]>> = {
  BOOKED: ['PICKED_UP', 'CANCELLED'],
  PICKED_UP: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'NDR', 'DELIVERED', 'RTO_INITIATED'],
  IN_TRANSIT: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'NDR', 'DELIVERED', 'RTO_INITIATED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'NDR', 'RTO_INITIATED'],
  NDR: ['OUT_FOR_DELIVERY', 'IN_TRANSIT', 'DELIVERED', 'RTO_INITIATED'],
  RTO_INITIATED: ['RTO_IN_TRANSIT', 'RTO_DELIVERED'],
  RTO_IN_TRANSIT: ['RTO_DELIVERED'],
  DELIVERED: [],
  RTO_DELIVERED: [],
  CANCELLED: [],
};

/** The status staff most likely record next — the one primary button. Exceptions live in "More". */
const PRIMARY_NEXT: Readonly<Record<ManualShipmentStatus, ManualShipmentStatus | null>> = {
  BOOKED: 'PICKED_UP',
  PICKED_UP: 'IN_TRANSIT',
  IN_TRANSIT: 'OUT_FOR_DELIVERY',
  OUT_FOR_DELIVERY: 'DELIVERED',
  NDR: 'OUT_FOR_DELIVERY',
  RTO_INITIATED: 'RTO_IN_TRANSIT',
  RTO_IN_TRANSIT: 'RTO_DELIVERED',
  DELIVERED: null,
  RTO_DELIVERED: null,
  CANCELLED: null,
};

/** Recordable only through their own dialogs, never as a quick "next" button. */
export const EXCEPTION_STATUSES: readonly ManualShipmentStatus[] = ['NDR', 'RTO_INITIATED', 'CANCELLED'];

export const TERMINAL_STATUSES: readonly ManualShipmentStatus[] = ['DELIVERED', 'RTO_DELIVERED', 'CANCELLED'];

/** Statuses before the courier has the parcel: the booking can still be edited or cancelled. */
export const PRE_PICKUP_STATUSES: readonly ManualShipmentStatus[] = ['BOOKED'];

/** The two statuses bulk buttons and scan mode may set. Delivery is never bulk-clicked. */
export const BULK_TARGET_STATUSES: readonly ManualShipmentStatus[] = ['PICKED_UP', 'IN_TRANSIT'];

export const NDR_REASONS = [
  'customer_unavailable',
  'address_issue',
  'refused',
  'reschedule_requested',
  'other',
] as const;
export type NdrReason = (typeof NDR_REASONS)[number];

export const NDR_REASON_ADMIN_LABELS: Readonly<Record<NdrReason, string>> = {
  customer_unavailable: 'Customer not available',
  address_issue: 'Address issue',
  refused: 'Refused by customer',
  reschedule_requested: 'Customer asked to reschedule',
  other: 'Other',
};

/** Friendly reason shown to the customer after "Delivery attempt failed". */
export const NDR_REASON_CUSTOMER_TEXT: Readonly<Record<NdrReason, string>> = {
  customer_unavailable: 'Nobody was available to receive the parcel.',
  address_issue: 'The courier could not find the address.',
  refused: 'The parcel was not accepted at delivery.',
  reschedule_requested: 'Delivery was rescheduled at your request.',
  other: 'The courier could not complete the delivery.',
};

export const ADMIN_LABELS: Readonly<Record<ManualShipmentStatus, string>> = {
  BOOKED: 'Booked',
  PICKED_UP: 'Picked up',
  IN_TRANSIT: 'In transit',
  OUT_FOR_DELIVERY: 'Out for delivery',
  NDR: 'Delivery failed',
  DELIVERED: 'Delivered',
  RTO_INITIATED: 'Return to origin',
  RTO_IN_TRANSIT: 'Returning',
  RTO_DELIVERED: 'Returned to warehouse',
  CANCELLED: 'Booking cancelled',
};

/** Button text for recording `to`. */
export const ACTION_LABELS: Readonly<Record<ManualShipmentStatus, string>> = {
  BOOKED: 'Record booking',
  PICKED_UP: 'Mark picked up',
  IN_TRANSIT: 'Mark in transit',
  OUT_FOR_DELIVERY: 'Mark out for delivery',
  NDR: 'Delivery failed',
  DELIVERED: 'Mark delivered',
  RTO_INITIATED: 'Return to origin',
  RTO_IN_TRANSIT: 'Mark returning',
  RTO_DELIVERED: 'Mark returned to warehouse',
  CANCELLED: 'Cancel booking',
};

export const CUSTOMER_LABELS: Readonly<Record<ManualShipmentStatus, string>> = {
  BOOKED: 'Courier booked',
  PICKED_UP: 'Picked up by courier',
  IN_TRANSIT: 'In transit',
  OUT_FOR_DELIVERY: 'Out for delivery today',
  NDR: 'Delivery attempt failed — the courier will try again',
  DELIVERED: 'Delivered',
  RTO_INITIATED: 'Returning to Khilona Junction',
  RTO_IN_TRANSIT: 'Returning to Khilona Junction',
  RTO_DELIVERED: 'Returning to Khilona Junction',
  // A cancelled booking is an internal re-booking; the customer sees the order as being prepared.
  CANCELLED: 'Being prepared',
};

/** Prefilled (editable) customer message per recorded status. */
export const DEFAULT_CUSTOMER_MESSAGES: Readonly<Record<ManualShipmentStatus, string>> = {
  BOOKED: 'Your order is packed and a courier has been booked.',
  PICKED_UP: 'The courier has picked up your parcel.',
  IN_TRANSIT: 'Your parcel is on its way.',
  OUT_FOR_DELIVERY: 'Your parcel is out for delivery today.',
  NDR: 'The courier could not deliver your parcel and will try again.',
  DELIVERED: 'Your parcel has been delivered. Enjoy!',
  RTO_INITIATED: 'Your parcel is being returned to us. We will contact you.',
  RTO_IN_TRANSIT: 'Your parcel is being returned to us.',
  RTO_DELIVERED: 'Your parcel has come back to us. We will contact you.',
  CANCELLED: 'Your order is being prepared.',
};

export const CUSTOMER_MESSAGE_MAX = 200;
export const INTERNAL_NOTE_MAX = 1000;
export const LOCATION_MAX = 120;
export const CORRECTION_REASON_MIN = 10;
/** The recorder may undo their own event for this long. */
export const UNDO_WINDOW_MS = 10 * 60_000;
/** Tolerated clock skew between a phone and the server for "occurred at". */
export const FUTURE_SKEW_MS = 5 * 60_000;
/** AWB: 4–40 letters, digits or hyphens, stored upper-case. */
export const AWB_PATTERN = /^[A-Z0-9-]{4,40}$/;

export function isManualShipmentStatus(v: unknown): v is ManualShipmentStatus {
  return typeof v === 'string' && (MANUAL_SHIPMENT_STATUSES as readonly string[]).includes(v);
}

export function isTerminal(status: ManualShipmentStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

/** May `to` be recorded after `from`? A repeated IN_TRANSIT is allowed (location update). */
export function canRecord(from: ManualShipmentStatus, to: ManualShipmentStatus): boolean {
  return MANUAL_TRANSITIONS[from].includes(to);
}

/** True when recording `to` after `from` changes the shipment's status (not a location update). */
export function changesStatus(from: ManualShipmentStatus, to: ManualShipmentStatus): boolean {
  return from !== to;
}

export function allowedNext(from: ManualShipmentStatus): ManualShipmentStatus[] {
  return [...MANUAL_TRANSITIONS[from]];
}

export function primaryNext(from: ManualShipmentStatus): ManualShipmentStatus | null {
  return PRIMARY_NEXT[from];
}

/** Statuses for the "More" menu: allowed, but not the primary action. */
export function secondaryNext(from: ManualShipmentStatus): ManualShipmentStatus[] {
  const primary = PRIMARY_NEXT[from];
  return MANUAL_TRANSITIONS[from].filter((s) => s !== primary);
}

export interface TransitionRequirements {
  /** NDR needs one of NDR_REASONS. */
  ndrReason: boolean;
  /** DELIVERED needs "I checked delivery on the partner panel". */
  deliveryConfirmed: boolean;
  /** A proof-of-delivery file may be attached. */
  proofAllowed: boolean;
}

export function requirementsFor(to: ManualShipmentStatus): TransitionRequirements {
  return {
    ndrReason: to === 'NDR',
    deliveryConfirmed: to === 'DELIVERED',
    proofAllowed: to === 'DELIVERED',
  };
}

export interface RecordInput {
  ndrReason?: string | null;
  deliveryConfirmed?: boolean;
  customerMessage?: string | null;
  location?: string | null;
  /** When the event happened. */
  occurredAt: Date;
  /** When the shipment's previous event happened; a new one may not precede it. */
  previousOccurredAt?: Date | null;
  now: Date;
}

export type Refusal = { ok: false; code: string; message: string };
export type Verdict = { ok: true } | Refusal;

const refuse = (code: string, message: string): Refusal => ({ ok: false, code, message });

/** The event time rule: valid, not in the future, not before the previous event. */
export function checkOccurredAt(occurredAt: Date, previous: Date | null | undefined, now: Date): Verdict {
  if (!(occurredAt instanceof Date) || Number.isNaN(occurredAt.getTime())) {
    return refuse('INVALID_EVENT_TIME', 'Enter when this happened.');
  }
  if (occurredAt.getTime() > now.getTime() + FUTURE_SKEW_MS) {
    return refuse('EVENT_IN_FUTURE', 'The event time cannot be in the future.');
  }
  if (previous && occurredAt.getTime() < previous.getTime()) {
    return refuse('EVENT_BEFORE_PREVIOUS', 'The event time cannot be earlier than the previous update.');
  }
  return { ok: true };
}

/** Full validation of one recorded event. The API calls this for every event, in order. */
export function validateRecord(from: ManualShipmentStatus, to: ManualShipmentStatus, input: RecordInput): Verdict {
  if (!canRecord(from, to)) {
    const allowed = allowedNext(from).map((s) => ADMIN_LABELS[s]);
    return refuse(
      'INVALID_SHIPMENT_TRANSITION',
      `Cannot go from "${ADMIN_LABELS[from]}" to "${ADMIN_LABELS[to]}". ${
        allowed.length ? `Allowed next: ${allowed.join(', ')}.` : 'This shipment is closed.'
      }`,
    );
  }
  const req = requirementsFor(to);
  if (req.ndrReason && !(NDR_REASONS as readonly string[]).includes(String(input.ndrReason ?? ''))) {
    return refuse('NDR_REASON_REQUIRED', 'Choose why the delivery failed.');
  }
  if (req.deliveryConfirmed && input.deliveryConfirmed !== true) {
    return refuse('DELIVERY_NOT_CONFIRMED', 'Confirm that you checked the delivery on the partner panel.');
  }
  if ((input.customerMessage ?? '').length > CUSTOMER_MESSAGE_MAX) {
    return refuse('MESSAGE_TOO_LONG', `The customer message can be at most ${CUSTOMER_MESSAGE_MAX} characters.`);
  }
  if ((input.location ?? '').length > LOCATION_MAX) {
    return refuse('LOCATION_TOO_LONG', `The location can be at most ${LOCATION_MAX} characters.`);
  }
  return checkOccurredAt(input.occurredAt, input.previousOccurredAt, input.now);
}

/** Customer-facing label; NDR gets its friendly reason appended. */
export function customerLabel(status: ManualShipmentStatus, ndrReason?: string | null): string {
  if (status === 'NDR' && ndrReason && (NDR_REASONS as readonly string[]).includes(ndrReason)) {
    return `${CUSTOMER_LABELS.NDR}. ${NDR_REASON_CUSTOMER_TEXT[ndrReason as NdrReason]}`;
  }
  return CUSTOMER_LABELS[status];
}

/** Trim + upper-case; scanners add whitespace and some panels print lower-case. */
export function normalizeAwb(raw: string): string {
  return String(raw ?? '').replace(/\s+/g, '').toUpperCase();
}

export function isValidAwb(awb: string): boolean {
  return AWB_PATTERN.test(awb);
}

/**
 * Fills a partner's tracking URL template ("https://…/{awb}"). Returns null when
 * there is no template, the template has no {awb}, or the result is not https.
 */
export function buildTrackingUrl(template: string | null | undefined, awb: string): string | null {
  if (!template || !template.includes('{awb}') || !awb) return null;
  const url = template.split('{awb}').join(encodeURIComponent(awb));
  return isHttpsUrl(url) ? url : null;
}

export function isHttpsUrl(value: string | null | undefined, maxLength = 500): boolean {
  if (!value || value.length > maxLength) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/** The AWB hint is advisory: a mismatch warns, it never blocks. Bad patterns are ignored. */
export function awbHintWarning(awb: string, hintPattern: string | null | undefined): string | null {
  if (!hintPattern) return null;
  let re: RegExp;
  try {
    re = new RegExp(hintPattern);
  } catch {
    return null;
  }
  return re.test(awb) ? null : 'This AWB does not look like this partner’s usual format. Check it before saving.';
}
