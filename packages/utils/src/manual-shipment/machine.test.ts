import { describe, expect, it } from 'vitest';
import {
  ACTION_LABELS,
  ADMIN_LABELS,
  BULK_TARGET_STATUSES,
  CUSTOMER_LABELS,
  CUSTOMER_MESSAGE_MAX,
  DEFAULT_CUSTOMER_MESSAGES,
  FUTURE_SKEW_MS,
  MANUAL_SHIPMENT_STATUSES,
  MANUAL_TRANSITIONS,
  NDR_REASONS,
  NDR_REASON_ADMIN_LABELS,
  NDR_REASON_CUSTOMER_TEXT,
  allowedNext,
  awbHintWarning,
  buildTrackingUrl,
  canRecord,
  changesStatus,
  checkOccurredAt,
  customerLabel,
  isHttpsUrl,
  isManualShipmentStatus,
  isTerminal,
  isValidAwb,
  normalizeAwb,
  primaryNext,
  requirementsFor,
  secondaryNext,
  validateRecord,
  type ManualShipmentStatus,
} from './machine';
import { CUSTOMER_STEPS, customerProgress, formatArrivalDate } from './customer-progress';

/** The specification, written out independently of MANUAL_TRANSITIONS. */
const SPEC: Record<ManualShipmentStatus, ManualShipmentStatus[]> = {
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

const now = new Date('2026-11-27T10:00:00Z');
const ok = { occurredAt: now, now, ndrReason: 'refused', deliveryConfirmed: true };

describe('manual shipment transitions — every from → to', () => {
  for (const from of MANUAL_SHIPMENT_STATUSES) {
    for (const to of MANUAL_SHIPMENT_STATUSES) {
      const allowed = SPEC[from].includes(to);
      it(`${from} → ${to} is ${allowed ? 'allowed' : 'refused'}`, () => {
        expect(canRecord(from, to)).toBe(allowed);
        const verdict = validateRecord(from, to, ok);
        expect(verdict.ok).toBe(allowed);
        if (!verdict.ok) expect(verdict.code).toBe('INVALID_SHIPMENT_TRANSITION');
      });
    }
  }

  it('matches the specification table exactly', () => {
    expect(Object.fromEntries(Object.entries(MANUAL_TRANSITIONS).map(([k, v]) => [k, [...v]]))).toEqual(SPEC);
  });

  it('names the allowed next steps when refusing, or says the shipment is closed', () => {
    const open = validateRecord('BOOKED', 'DELIVERED', ok);
    expect(open.ok === false && open.message).toContain('Allowed next: Picked up, Booking cancelled.');
    const closed = validateRecord('DELIVERED', 'NDR', ok);
    expect(closed.ok === false && closed.message).toContain('This shipment is closed.');
  });
});

describe('primary and secondary actions', () => {
  it('offers one primary action and the rest in "More"', () => {
    for (const s of MANUAL_SHIPMENT_STATUSES) {
      const primary = primaryNext(s);
      if (primary) expect(canRecord(s, primary)).toBe(true);
      expect(secondaryNext(s)).not.toContain(primary);
      expect([...(primary ? [primary] : []), ...secondaryNext(s)].sort()).toEqual(allowedNext(s).sort());
    }
    expect(primaryNext('BOOKED')).toBe('PICKED_UP');
    expect(primaryNext('NDR')).toBe('OUT_FOR_DELIVERY');
    expect(primaryNext('DELIVERED')).toBeNull();
  });

  it('allows bulk only for picked up and in transit', () => {
    expect([...BULK_TARGET_STATUSES]).toEqual(['PICKED_UP', 'IN_TRANSIT']);
  });

  it('treats a repeated in-transit as a location update, not a status change', () => {
    expect(changesStatus('IN_TRANSIT', 'IN_TRANSIT')).toBe(false);
    expect(changesStatus('PICKED_UP', 'IN_TRANSIT')).toBe(true);
  });

  it('knows terminal statuses and valid status names', () => {
    expect(MANUAL_SHIPMENT_STATUSES.filter(isTerminal)).toEqual(['DELIVERED', 'RTO_DELIVERED', 'CANCELLED']);
    expect(isManualShipmentStatus('NDR')).toBe(true);
    expect(isManualShipmentStatus('EXCEPTION')).toBe(false);
    expect(isManualShipmentStatus(7)).toBe(false);
  });
});

describe('required fields per transition', () => {
  it('needs a reason for NDR', () => {
    expect(requirementsFor('NDR')).toEqual({ ndrReason: true, deliveryConfirmed: false, proofAllowed: false });
    const missing = validateRecord('IN_TRANSIT', 'NDR', { occurredAt: now, now });
    expect(missing).toMatchObject({ ok: false, code: 'NDR_REASON_REQUIRED' });
    const bogus = validateRecord('IN_TRANSIT', 'NDR', { occurredAt: now, now, ndrReason: 'lost' });
    expect(bogus.ok).toBe(false);
    for (const r of NDR_REASONS) {
      expect(validateRecord('IN_TRANSIT', 'NDR', { occurredAt: now, now, ndrReason: r }).ok).toBe(true);
    }
  });

  it('needs the partner-panel confirmation for DELIVERED', () => {
    expect(requirementsFor('DELIVERED')).toEqual({ ndrReason: false, deliveryConfirmed: true, proofAllowed: true });
    expect(validateRecord('OUT_FOR_DELIVERY', 'DELIVERED', { occurredAt: now, now })).toMatchObject({
      ok: false,
      code: 'DELIVERY_NOT_CONFIRMED',
    });
    expect(validateRecord('OUT_FOR_DELIVERY', 'DELIVERED', { occurredAt: now, now, deliveryConfirmed: true }).ok).toBe(true);
  });

  it('limits the customer message and location', () => {
    const long = 'x'.repeat(CUSTOMER_MESSAGE_MAX + 1);
    expect(validateRecord('BOOKED', 'PICKED_UP', { occurredAt: now, now, customerMessage: long })).toMatchObject({ code: 'MESSAGE_TOO_LONG' });
    expect(validateRecord('BOOKED', 'PICKED_UP', { occurredAt: now, now, customerMessage: 'x'.repeat(CUSTOMER_MESSAGE_MAX) }).ok).toBe(true);
    expect(validateRecord('BOOKED', 'PICKED_UP', { occurredAt: now, now, location: 'y'.repeat(121) })).toMatchObject({ code: 'LOCATION_TOO_LONG' });
    expect(validateRecord('BOOKED', 'PICKED_UP', { occurredAt: now, now, customerMessage: null, location: null }).ok).toBe(true);
  });
});

describe('event time rules', () => {
  it('refuses invalid dates', () => {
    expect(checkOccurredAt(new Date('nope'), null, now)).toMatchObject({ code: 'INVALID_EVENT_TIME' });
    expect(checkOccurredAt('2026' as unknown as Date, null, now)).toMatchObject({ code: 'INVALID_EVENT_TIME' });
  });
  it('refuses the future beyond the skew allowance', () => {
    expect(checkOccurredAt(new Date(now.getTime() + FUTURE_SKEW_MS), null, now).ok).toBe(true);
    expect(checkOccurredAt(new Date(now.getTime() + FUTURE_SKEW_MS + 1), null, now)).toMatchObject({ code: 'EVENT_IN_FUTURE' });
  });
  it('refuses a time before the previous event', () => {
    const prev = new Date(now.getTime() - 1000);
    expect(checkOccurredAt(new Date(prev.getTime() - 1), prev, now)).toMatchObject({ code: 'EVENT_BEFORE_PREVIOUS' });
    expect(checkOccurredAt(prev, prev, now).ok).toBe(true);
    expect(validateRecord('BOOKED', 'PICKED_UP', { occurredAt: new Date(0), previousOccurredAt: prev, now }).ok).toBe(false);
  });
});

describe('labels', () => {
  it('has every label for every status', () => {
    for (const s of MANUAL_SHIPMENT_STATUSES) {
      expect(ADMIN_LABELS[s]).toBeTruthy();
      expect(ACTION_LABELS[s]).toBeTruthy();
      expect(CUSTOMER_LABELS[s]).toBeTruthy();
      expect(DEFAULT_CUSTOMER_MESSAGES[s].length).toBeLessThanOrEqual(CUSTOMER_MESSAGE_MAX);
    }
    for (const r of NDR_REASONS) {
      expect(NDR_REASON_ADMIN_LABELS[r]).toBeTruthy();
      expect(NDR_REASON_CUSTOMER_TEXT[r]).toBeTruthy();
    }
  });
  it('uses the agreed customer wording', () => {
    expect(customerLabel('BOOKED')).toBe('Courier booked');
    expect(customerLabel('OUT_FOR_DELIVERY')).toBe('Out for delivery today');
    expect(customerLabel('RTO_IN_TRANSIT')).toBe('Returning to Khilona Junction');
    expect(customerLabel('CANCELLED')).toBe('Being prepared');
    expect(customerLabel('NDR')).toBe('Delivery attempt failed — the courier will try again');
    expect(customerLabel('NDR', 'refused')).toBe(
      'Delivery attempt failed — the courier will try again. The parcel was not accepted at delivery.',
    );
    expect(customerLabel('NDR', 'not-a-reason')).toBe(CUSTOMER_LABELS.NDR);
  });
});

describe('AWB and tracking URLs', () => {
  it('normalizes scanner input', () => {
    expect(normalizeAwb('  ab 12-34\n')).toBe('AB12-34');
    expect(normalizeAwb(undefined as unknown as string)).toBe('');
    expect(isValidAwb('AB12')).toBe(true);
    expect(isValidAwb('AB1')).toBe(false);
    expect(isValidAwb('A'.repeat(41))).toBe(false);
    expect(isValidAwb('AB_12')).toBe(false);
  });
  it('fills the template only when it yields an https URL', () => {
    expect(buildTrackingUrl('https://track.example/{awb}?x={awb}', 'AB 1')).toBe('https://track.example/AB%201?x=AB%201');
    expect(buildTrackingUrl(null, 'AB12')).toBeNull();
    expect(buildTrackingUrl('https://track.example/', 'AB12')).toBeNull();
    expect(buildTrackingUrl('http://track.example/{awb}', 'AB12')).toBeNull();
    expect(buildTrackingUrl('https://track.example/{awb}', '')).toBeNull();
  });
  it('checks https URLs and length', () => {
    expect(isHttpsUrl('https://a.example/x')).toBe(true);
    expect(isHttpsUrl('ftp://a.example')).toBe(false);
    expect(isHttpsUrl('not a url')).toBe(false);
    expect(isHttpsUrl(null)).toBe(false);
    expect(isHttpsUrl(`https://a.example/${'x'.repeat(500)}`)).toBe(false);
  });
  it('warns, never blocks, on an AWB that misses the partner hint', () => {
    expect(awbHintWarning('123456789012', '^\\d{12}$')).toBeNull();
    expect(awbHintWarning('ABC', '^\\d{12}$')).toMatch(/does not look like/);
    expect(awbHintWarning('ABC', null)).toBeNull();
    expect(awbHintWarning('ABC', '([')).toBeNull();
  });
});

describe('customer progress', () => {
  it('walks the five steps from order and shipment status', () => {
    expect(CUSTOMER_STEPS).toEqual(['ordered', 'packed', 'shipped', 'out_for_delivery', 'delivered']);
    expect(customerProgress({ orderStatus: 'confirmed' })).toEqual({ currentIndex: 0, current: 'ordered', exception: null, done: false });
    expect(customerProgress({ orderStatus: 'ready_to_ship', shipmentStatus: 'BOOKED' }).current).toBe('packed');
    expect(customerProgress({ orderStatus: 'shipped', shipmentStatus: 'IN_TRANSIT' }).current).toBe('shipped');
    expect(customerProgress({ orderStatus: 'out_for_delivery', shipmentStatus: 'OUT_FOR_DELIVERY' }).current).toBe('out_for_delivery');
    expect(customerProgress({ orderStatus: 'delivered', shipmentStatus: 'DELIVERED' })).toMatchObject({ current: 'delivered', done: true });
    expect(customerProgress({ orderStatus: 'weird' }).current).toBe('ordered');
  });
  it('never shows less than the parcel reached, and hides a cancelled booking', () => {
    expect(customerProgress({ orderStatus: 'ready_to_ship', shipmentStatus: 'PICKED_UP' }).current).toBe('shipped');
    expect(customerProgress({ orderStatus: 'packed', shipmentStatus: 'CANCELLED' })).toMatchObject({ current: 'packed', exception: null });
    expect(customerProgress({ orderStatus: 'packed', shipmentStatus: 'SOMETHING' }).current).toBe('packed');
  });
  it('marks exceptions', () => {
    expect(customerProgress({ orderStatus: 'out_for_delivery', shipmentStatus: 'NDR' }).exception).toBe('delivery_failed');
    expect(customerProgress({ orderStatus: 'shipped', shipmentStatus: 'DELIVERY_FAILED' }).exception).toBe('delivery_failed');
    expect(customerProgress({ orderStatus: 'shipped', shipmentStatus: 'RTO_IN_TRANSIT' })).toMatchObject({ exception: 'returning', current: 'shipped', done: false });
    expect(customerProgress({ orderStatus: 'partially_returned', shipmentStatus: 'RTO_DELIVERED' }).done).toBe(true);
    expect(customerProgress({ orderStatus: 'cancelled' })).toMatchObject({ exception: 'cancelled', done: true });
    expect(customerProgress({ orderStatus: 'confirmed', onHold: true }).exception).toBe('on_hold');
    expect(customerProgress({ orderStatus: 'shipped', shipmentStatus: 'IN_TRANSIT', onHold: true }).exception).toBeNull();
    expect(customerProgress({ orderStatus: null as unknown as string, shipmentStatus: null }).current).toBe('ordered');
  });
  it('formats the arrival date in IST', () => {
    expect(formatArrivalDate('2026-12-02')).toBe('Wed, 2 Dec');
    expect(formatArrivalDate('2026-13-45')).toBeNull();
    expect(formatArrivalDate('soon')).toBeNull();
    expect(formatArrivalDate(null)).toBeNull();
  });
});
