/* eslint-disable @typescript-eslint/no-explicit-any -- in-memory fakes */
import { describe, expect, it, vi } from 'vitest';
import { MANUAL_SHIPMENT_STATUSES } from '@repo/types';
import { MANUAL_SHIPMENT_STATUS_VALUES, bookManualShipmentSchema, manualPartnersSchema, recordManualEventSchema } from '@repo/types';
import {
  CORRECTION_CODE,
  effectiveEvents,
  latestCorrectable,
  notificationKindFor,
  orderTargetFor,
  planEvents,
  statusFromHistory,
  undoBlocker,
  undoableEventId,
  type StoredEvent,
} from '../src/modules/shipping/manual/manual-shipment.core';
import { requestHash, requireIdempotencyKey, stableStringify } from '../src/modules/shipping/manual/idempotency';
import { buildShipmentNotification } from '../src/modules/notifications/shipment-status-notification';
import { CustomerShipmentService } from '../src/modules/shipping/manual/customer-shipment.service';
import { ManualShipmentNotifierService } from '../src/modules/shipping/manual/manual-shipment-notifier.service';
import { DEFAULT_MANUAL_PARTNERS, ManualPartnersService } from '../src/modules/shipping/manual/manual-partners.service';

const now = new Date('2026-11-27T10:00:00Z');
const ago = (min: number) => new Date(now.getTime() - min * 60_000);
const ev = (id: string, status: string | null, min: number, payload: Record<string, unknown> = {}, code?: string): StoredEvent => ({
  id,
  providerCode: code ?? `MANUAL_${status}`,
  normalizedStatus: status,
  occurredAt: ago(min),
  createdAt: ago(min),
  rawPayload: { source: 'manual', adminId: 'a1', ...payload },
});

describe('shared vocabularies agree', () => {
  it('the DTO status list is the state machine list', () => {
    expect([...MANUAL_SHIPMENT_STATUS_VALUES]).toEqual([...MANUAL_SHIPMENT_STATUSES]);
  });
  it('the zod schemas mirror the API rules', () => {
    expect(bookManualShipmentSchema.safeParse({ partnerKey: 'dtdc', awb: ' ab-1234 ', bookedAt: '2026-11-27T10:00:00+05:30' }).data?.awb).toBe('AB-1234');
    expect(bookManualShipmentSchema.safeParse({ partnerKey: 'dtdc', awb: 'AB', bookedAt: '2026-11-27T10:00:00+05:30' }).success).toBe(false);
    expect(bookManualShipmentSchema.safeParse({ partnerKey: 'dtdc', awb: 'AB12', bookedAt: '2026-11-27T10:00:00Z', trackingUrl: 'http://x.test' }).success).toBe(false);
    expect(recordManualEventSchema.safeParse({ expectedShipmentStatus: 'BOOKED', status: 'BOOKED', occurredAt: '2026-11-27T10:00:00Z' }).success).toBe(false);
    expect(manualPartnersSchema.safeParse([{ key: 'a_b', displayName: 'AB', active: true }, { key: 'a_b', displayName: 'AB2', active: true }]).success).toBe(false);
    expect(manualPartnersSchema.safeParse([{ key: 'ok', displayName: 'Ok', active: true, trackingUrlTemplate: 'https://t.test/x' }]).success).toBe(false);
    expect(manualPartnersSchema.safeParse(DEFAULT_MANUAL_PARTNERS).success).toBe(true);
  });
});

describe('planEvents', () => {
  it('validates a go-live sequence in order and notifies once per visible step', () => {
    const p = planEvents('BOOKED', ago(60), [
      { status: 'PICKED_UP', occurredAt: ago(50) },
      { status: 'IN_TRANSIT', occurredAt: ago(40) },
      { status: 'OUT_FOR_DELIVERY', occurredAt: ago(30) },
    ], now, null);
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.events.map((e) => e.notify)).toEqual(['shipped', null, 'out_for_delivery']);
    expect(p.finalStatus).toBe('OUT_FOR_DELIVERY');
    expect(p.events[0]!.customerMessage).toBe('The courier has picked up your parcel.');
  });
  it('reports which update is wrong', () => {
    const p = planEvents('BOOKED', null, [{ status: 'PICKED_UP', occurredAt: ago(5) }, { status: 'BOOKED', occurredAt: ago(4) }], now, null);
    expect(p).toMatchObject({ ok: false, index: 1, code: 'INVALID_SHIPMENT_TRANSITION' });
  });
  it('lets staff force or suppress the customer notification', () => {
    const forced = planEvents('PICKED_UP', null, [{ status: 'IN_TRANSIT', occurredAt: ago(1), notifyCustomer: true }], now, 'shipped');
    expect(forced.ok && forced.events[0]!.notify).toBe('shipped');
    const quiet = planEvents('IN_TRANSIT', null, [{ status: 'OUT_FOR_DELIVERY', occurredAt: ago(1), notifyCustomer: false }], now, 'shipped');
    expect(quiet.ok && quiet.events[0]!.notify).toBeNull();
    const rto = planEvents('IN_TRANSIT', null, [{ status: 'RTO_INITIATED', occurredAt: ago(1), notifyCustomer: true }], now, 'shipped');
    expect(rto.ok && rto.events[0]!.notify).toBeNull();
  });
});

describe('order effects and notification kinds', () => {
  it('maps each status to the order exactly like courier tracking, plus booking and cancel', () => {
    expect(orderTargetFor('BOOKED')).toEqual({ orderStatus: 'ready_to_ship', fulfillmentStatus: 'packed' });
    expect(orderTargetFor('CANCELLED')).toEqual({ orderStatus: 'packed', fulfillmentStatus: 'packed' });
    expect(orderTargetFor('PICKED_UP')).toEqual({ orderStatus: 'shipped', fulfillmentStatus: 'shipped' });
    expect(orderTargetFor('OUT_FOR_DELIVERY')?.orderStatus).toBe('out_for_delivery');
    expect(orderTargetFor('DELIVERED')).toEqual({ orderStatus: 'delivered', fulfillmentStatus: 'delivered' });
    expect(orderTargetFor('RTO_DELIVERED')).toEqual({ orderStatus: 'partially_returned', fulfillmentStatus: 'returned' });
    expect(orderTargetFor('NDR')?.orderStatus).toBe('shipped');
  });
  it('announces only the customer-visible steps', () => {
    expect(MANUAL_SHIPMENT_STATUSES.map((s) => notificationKindFor(s))).toEqual([
      null, 'shipped', 'shipped', 'out_for_delivery', 'delivery_failed', 'delivered', null, null, null, null,
    ]);
  });
});

describe('history, undo and corrections', () => {
  const history = [ev('b', 'BOOKED', 30), ev('p', 'PICKED_UP', 20), ev('t', 'IN_TRANSIT', 5)];
  it('derives the status from the effective history', () => {
    expect(statusFromHistory(history)).toBe('IN_TRANSIT');
    const undone = [...history, ev('c', null, 1, { correctsEventId: 't', kind: 'undo' }, CORRECTION_CODE)];
    expect(statusFromHistory(undone)).toBe('PICKED_UP');
    expect(effectiveEvents(undone).map((e) => e.id)).toEqual(['b', 'p']);
    expect(statusFromHistory([])).toBe('BOOKED');
  });
  it('allows undo only of your own latest update within 10 minutes', () => {
    const latest = latestCorrectable(history);
    expect(latest?.id).toBe('t');
    expect(undoBlocker(latest, latest, 'a1', now)).toBeNull();
    expect(undoBlocker(latest, latest, 'a2', now)?.code).toBe('UNDO_NOT_OWN');
    expect(undoBlocker(history[1]!, latest, 'a1', now)?.code).toBe('UNDO_NOT_LATEST');
    expect(undoBlocker(latest, latest, 'a1', new Date(now.getTime() + 6 * 60_000))?.code).toBe('UNDO_WINDOW_PASSED');
    expect(undoableEventId(history, 'a1', now)).toBe('t');
    expect(undoableEventId(history, 'a2', now)).toBeNull();
  });
  it('never offers to undo the booking, a cancelled booking or a restocked return', () => {
    expect(latestCorrectable([ev('b', 'BOOKED', 3)])).toBeNull();
    expect(latestCorrectable([ev('b', 'BOOKED', 3), ev('x', 'CANCELLED', 1)])).toBeNull();
    expect(latestCorrectable([ev('b', 'BOOKED', 3), ev('r', 'RTO_DELIVERED', 1)])).toBeNull();
  });
});

describe('idempotency helpers', () => {
  it('hashes bodies independent of key order', () => {
    expect(stableStringify({ b: 1, a: [2, { d: 1, c: 2 }], u: undefined })).toBe('{"a":[2,{"c":2,"d":1}],"b":1}');
    expect(requestHash('r', { a: 1, b: 2 })).toBe(requestHash('r', { b: 2, a: 1 }));
    expect(requestHash('r', { a: 1 })).not.toBe(requestHash('s', { a: 1 }));
  });
  it('requires a sane Idempotency-Key header', () => {
    expect(requireIdempotencyKey('2b7f6a1e-1111-4abc-8def-000000000001')).toBe('2b7f6a1e-1111-4abc-8def-000000000001');
    expect(() => requireIdempotencyKey(undefined)).toThrow();
    expect(() => requireIdempotencyKey('short')).toThrow();
    expect(() => requireIdempotencyKey('has spaces in it')).toThrow();
  });
});

describe('customer notifications', () => {
  it('names the partner, AWB and tracking link', () => {
    const c = buildShipmentNotification({ kind: 'shipped', orderNumber: 'KJ-1', orderUrl: 'https://w/o/1', partner: 'Delhivery', awb: 'AB12', trackingUrl: 'https://t/AB12' });
    expect(c.type).toBe('order_shipped');
    expect(c.sms).toBe('Khilona Junction: Your order #KJ-1 has shipped. Delhivery, tracking number AB12. Track: https://t/AB12');
    expect(c.ctaUrl).toBe('https://t/AB12');
    expect(c.ctaLabel).toBe('Track on Delhivery');
  });
  it('falls back to the order page without a tracking link and asks to reschedule on a failed attempt', () => {
    const c = buildShipmentNotification({ kind: 'delivery_failed', orderNumber: 'KJ-2', orderUrl: 'https://w/o/2', awb: 'X1' });
    expect(c.ctaUrl).toBe('https://w/o/2');
    expect(c.emailParagraphs.join(' ')).toContain('reschedule');
  });
});

describe('customer payload snapshot', () => {
  it('carries no internal field', async () => {
    const shipment = {
      id: 's1', orderId: 'o1', provider: 'manual', status: 'IN_TRANSIT', trackingId: 'AWB123', carrierName: 'DTDC', carrierId: 'dtdc',
      confirmedTotal: '75.00', bookedBy: 'admin-1', lastTrackedAt: new Date('2026-11-26T09:00:00Z'), updatedAt: new Date('2026-11-26T09:00:00Z'),
    };
    const repo = {
      liveShipmentForOrder: async () => shipment,
      activeHold: async () => null,
      details: async () => ({ trackingUrl: 'https://t.test/AWB123', expectedDeliveryOn: '2026-12-02', internalNote: 'fragile, staff only' }),
      events: async () => [
        ev('b', 'BOOKED', 120, { customerMessage: 'Your order is packed and a courier has been booked.', internalNote: 'cost 75' }),
        ev('p', 'PICKED_UP', 60, { customerMessage: 'Picked up', internalNote: 'Ravi handed it over' }),
        { ...ev('t', 'IN_TRANSIT', 30, { customerMessage: 'On its way' }), location: 'Delhi hub' } as any,
      ],
    };
    const svc = new CustomerShipmentService(repo as never, { findByOrder: async () => [] } as never, { enabled: async () => true } as never, { getSettingValue: async () => null } as never);
    const out = await svc.forOrder({ id: 'o1', status: 'shipped' });
    const normalized = JSON.parse(JSON.stringify(out, (_k, v) => v), (k, v) => (k === 'occurredAt' ? '<time>' : v));
    expect(normalized).toMatchInlineSnapshot(`
      {
        "shipment": {
          "awbCode": "AWB123",
          "courierName": "DTDC",
          "estimatedDelivery": "2026-12-02",
          "events": [
            {
              "label": "In transit",
              "location": "Delhi hub",
              "message": "On its way",
              "occurredAt": "<time>",
              "status": "IN_TRANSIT",
            },
            {
              "label": "Picked up by courier",
              "location": null,
              "message": "Picked up",
              "occurredAt": "<time>",
              "status": "PICKED_UP",
            },
            {
              "label": "Courier booked",
              "location": null,
              "message": "Your order is packed and a courier has been booked.",
              "occurredAt": "<time>",
              "status": "BOOKED",
            },
          ],
          "expectedDeliveryOn": "2026-12-02",
          "lastUpdatedAt": "2026-11-26T09:00:00.000Z",
          "status": "IN_TRANSIT",
          "statusLabel": "In transit",
          "trackingNumber": "AWB123",
          "trackingUrl": "https://t.test/AWB123",
        },
        "tracking": {
          "actionNeeded": null,
          "exception": null,
          "expectedDeliveryOn": "2026-12-02",
          "live": true,
          "step": "shipped",
          "stepIndex": 2,
          "support": null,
        },
      }
    `);
    const json = JSON.stringify(out);
    for (const secret of ['fragile', 'cost 75', 'Ravi', 'admin-1', '75.00', 'a1']) expect(json).not.toContain(secret);
  });

  it('is null with the flag off, so the legacy payload is untouched', async () => {
    const svc = new CustomerShipmentService({} as never, {} as never, { enabled: async () => false } as never, {} as never);
    expect(await svc.forOrder({ id: 'o1', status: 'shipped' })).toBeNull();
  });

  it('keeps the Shiprocket tracking page for Shiprocket shipments only', async () => {
    const legacy = { findByOrder: async () => [{ awbCode: 'SR1', courierName: 'Xpress', status: 'in transit', trackingUrl: null, updatedAt: now }] };
    const repo = { liveShipmentForOrder: async () => null, activeHold: async () => null };
    const svc = new CustomerShipmentService(repo as never, legacy as never, { enabled: async () => true } as never, {} as never);
    expect((await svc.forOrder({ id: 'o1', status: 'shipped' }))!.shipment!.trackingUrl).toBe('https://shiprocket.co/tracking/SR1');
  });
});

describe('partner registry', () => {
  it('falls back to the defaults (no invented URLs) when unset or invalid', async () => {
    const svc = new ManualPartnersService({ get: async () => ({ settings: {} }) } as never);
    const list = await svc.list();
    expect(list.map((p) => p.displayName)).toEqual(['Amazon Shipping', 'Delhivery', 'DTDC', 'Blue Dart', 'Ekart', 'XpressBees', 'Shadowfax', 'India Post', 'Other']);
    expect(list.every((p) => p.trackingUrlTemplate === null && p.panelUrl === null)).toBe(true);
    const bad = new ManualPartnersService({ get: async () => ({ settings: { partners: [{ key: 'X!', displayName: 1 }] } }) } as never);
    expect(await bad.list()).toEqual(DEFAULT_MANUAL_PARTNERS);
  });
  it('refuses an invalid registry on write', async () => {
    const svc = new ManualPartnersService({ get: async () => ({ settings: {} }), updateSettings: vi.fn() } as never);
    await expect(svc.replace([{ key: 'ok', displayName: 'Ok', active: true, panelUrl: 'http://insecure.test' }], 'a1')).rejects.toThrow(/https/);
  });
});

describe('outbox worker', () => {
  function harness(sendImpl: () => Promise<string>, attempts = 1) {
    const rows: Record<string, any> = { o1: { id: 'o1', orderId: 'ord', kind: 'shipped', status: 'pending', attempts: 0, payload: { partner: 'DTDC', awb: 'A1' } } };
    const repo = {
      claimOutbox: async (id: string) => (rows[id]?.status === 'pending' ? Object.assign(rows[id], { status: 'sending', attempts }) : null),
      finishOutbox: async (id: string, status: string, err: string | null) => Object.assign(rows[id], { status, lastError: err }),
    };
    const notifications = { sendShipmentStatus: vi.fn(sendImpl) };
    return { svc: new ManualShipmentNotifierService(repo as never, { registerWorker: () => null, consumesJobs: false } as never, notifications as never), rows, notifications };
  }
  it('sends once and passes only customer-safe values', async () => {
    const h = harness(async () => 'sent');
    expect(await h.svc.send('o1')).toBe('sent');
    expect(await h.svc.send('o1')).toBe('claimed_elsewhere');
    expect(h.notifications.sendShipmentStatus).toHaveBeenCalledWith('ord', 'shipped', { partner: 'DTDC', awb: 'A1', trackingUrl: null, message: null });
  });
  it('the sweeper touches nothing while the flag is off (the tables may not exist)', async () => {
    const repo = { dueOutbox: vi.fn() };
    const svc = new ManualShipmentNotifierService(repo as never, { registerWorker: () => null, consumesJobs: true } as never, {} as never, { enabled: async () => false } as never);
    expect(await svc.sweep()).toBe(0);
    expect(repo.dueOutbox).not.toHaveBeenCalled();
  });
  it('retries a failure, then gives up after three attempts', async () => {
    const h = harness(async () => { throw new Error('smtp down'); });
    expect(await h.svc.send('o1')).toBe('retry');
    expect(h.rows.o1.status).toBe('pending');
    const last = harness(async () => { throw new Error('smtp down'); }, 3);
    expect(await last.svc.send('o1')).toBe('failed');
  });
});
