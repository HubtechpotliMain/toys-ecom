/* eslint-disable @typescript-eslint/no-explicit-any -- PGlite rows and service fakes */
/**
 * Manual courier shipments against a real Postgres engine (PGlite, in memory),
 * with the schema built by replaying the real migration journal (0000…0099).
 *
 * Opt-in like alt-gallery-apply.integration.spec.ts: PGlite is not a repo
 * dependency. Point PGLITE_MODULE at an installed copy's entry file:
 *   $env:PGLITE_MODULE = 'C:/path/node_modules/@electric-sql/pglite/dist/index.js'
 *   npx vitest run test/manual-shipment.integration.spec.ts
 *
 * PGlite is a single session, so transactions are serialized here; races are
 * exercised as "two admins read the same state, the second write is stale".
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { drizzle } from 'drizzle-orm/pg-proxy';
import { OrdersRepository } from '../src/modules/orders/orders.repository';
import { OrdersAdminRepository } from '../src/modules/orders/orders-admin.repository';
import { OrderEngineService } from '../src/modules/orders/order-engine/order-engine.service';
import { FulfillmentGuardService } from '../src/modules/orders/fulfillment/fulfillment-guard.service';
import { CourierSettingsService } from '../src/modules/shipping/courier/courier-settings.service';
import { ShippingRepository } from '../src/modules/shipping/shipping.repository';
import { ManualShipmentRepository } from '../src/modules/shipping/manual/manual-shipment.repository';
import { ManualPartnersService } from '../src/modules/shipping/manual/manual-partners.service';
import { MANUAL_SHIPPING_FLAG, ManualShippingFlag } from '../src/modules/shipping/manual/manual-shipping.flag';
import { ManualShipmentService, type Actor } from '../src/modules/shipping/manual/manual-shipment.service';
import { ManualShipmentEventsService } from '../src/modules/shipping/manual/manual-shipment-events.service';
import { ManualShipmentEffects } from '../src/modules/shipping/manual/manual-shipment.effects';
import { ManualShipmentViewService } from '../src/modules/shipping/manual/manual-shipment-view.service';
import { ManualShipmentNotifierService } from '../src/modules/shipping/manual/manual-shipment-notifier.service';
import { CustomerShipmentService } from '../src/modules/shipping/manual/customer-shipment.service';

const MODULE = process.env.PGLITE_MODULE;
const DRIZZLE_DIR = path.resolve(__dirname, '../../../database/drizzle');

const ADMIN_A = 'aaaaaaaa-0000-4000-8000-000000000001';
const ADMIN_B = 'aaaaaaaa-0000-4000-8000-000000000002';
const SUPER = 'aaaaaaaa-0000-4000-8000-000000000009';
const A: Actor = { adminId: ADMIN_A, canCorrect: false };
const B: Actor = { adminId: ADMIN_B, canCorrect: false };
const S: Actor = { adminId: SUPER, canCorrect: true };

let n = 0;
const key = () => `test-key-${Date.now()}-${++n}`;
const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();

describe.skipIf(!MODULE)('manual courier shipments (PGlite, real migrations)', () => {
  let client: any;
  let svc: ManualShipmentService;
  let events: ManualShipmentEventsService;
  let view: ManualShipmentViewService;
  let customer: CustomerShipmentService;
  let notifier: ManualShipmentNotifierService;
  let flagOn = true;
  const emitted: any[] = [];
  const marketing: any[] = [];
  const restocked: string[] = [];
  const sent: any[] = [];

  const q = async (text: string, params: unknown[] = []) => (await client.query(text, params)).rows as any[];

  beforeAll(async () => {
    const { PGlite } = (await import(pathToFileURL(MODULE!).href)) as any;
    client = new PGlite();
    const journal = JSON.parse(fs.readFileSync(path.join(DRIZZLE_DIR, 'meta/_journal.json'), 'utf8'));
    for (const e of journal.entries) {
      const body = fs.readFileSync(path.join(DRIZZLE_DIR, `${e.tag}.sql`), 'utf8');
      for (const stmt of body.split('--> statement-breakpoint').map((s: string) => s.trim()).filter(Boolean)) {
        try {
          await client.exec(stmt);
        } catch (err) {
          // A handful of statements need extensions PGlite lacks (pg_trgm, vector); 0099 must not be one.
          if (e.tag.startsWith('0099')) throw err;
        }
      }
    }
    const db = drizzle(async (text, params, method) => {
      const r = await client.query(text, params as unknown[], { rowMode: method === 'all' ? 'array' : 'object' });
      return { rows: r.rows as never };
    });
    let chain: Promise<unknown> = Promise.resolve();
    (db as any).transaction = (fn: (tx: unknown) => Promise<unknown>) => {
      const run = chain.then(async () => {
        await client.exec('BEGIN');
        try {
          const out = await fn(db);
          await client.exec('COMMIT');
          return out;
        } catch (err) {
          await client.exec('ROLLBACK');
          throw err;
        }
      });
      chain = run.catch(() => undefined);
      return run;
    };
    const wrapper = { db } as never;
    const orders = new OrdersRepository(wrapper);
    const engine = new OrderEngineService(orders);
    const guard = new FulfillmentGuardService(orders, new OrdersAdminRepository(wrapper));
    const repo = new ManualShipmentRepository(wrapper);
    const partners = new ManualPartnersService(new CourierSettingsService(wrapper));
    const flag = new ManualShippingFlag({ getFeatureFlags: async () => [{ key: MANUAL_SHIPPING_FLAG, isEnabled: flagOn }] } as never);
    // The real packing flow is covered by its own tests; here it only has to move the order to packed.
    const packing = {
      startPacking: async (id: string) => engine.transition({ orderId: id, toStatus: 'processing' }).catch(() => undefined),
      completePacking: async (id: string) => engine.transition({ orderId: id, toStatus: 'packed' }),
    };
    const effects = new ManualShipmentEffects(
      { addJob: async () => null } as never,
      orders,
      { restoreStockForOrder: async (id: string) => (restocked.push(id), 'restocked') } as never,
      { emit: (e: unknown) => emitted.push(e) } as never,
      { emit: (e: unknown) => marketing.push(e) } as never,
    );
    svc = new ManualShipmentService(repo, partners, flag, orders, engine, guard, packing as never, effects);
    events = new ManualShipmentEventsService(repo, flag, orders, engine, effects);
    view = new ManualShipmentViewService(repo, partners, flag, orders, svc);
    customer = new CustomerShipmentService(repo, new ShippingRepository(wrapper), flag, { getSettingValue: async () => null } as never);
    notifier = new ManualShipmentNotifierService(repo, { registerWorker: () => null, consumesJobs: false } as never, {
      sendShipmentStatus: async (...a: unknown[]) => (sent.push(a), 'sent'),
    } as never);
  }, 240_000);

  beforeEach(() => {
    flagOn = true;
  });

  async function order(opts: { status?: string; method?: 'online' | 'cod'; paid?: boolean; codConfirmed?: boolean } = {}) {
    const { status = 'confirmed', method = 'online', paid = true, codConfirmed = true } = opts;
    const num = `KJ-T${++n}`;
    const [row] = await q(
      `insert into orders (order_number, status, payment_status, payment_method, subtotal, total_amount, shipping_address, billing_address)
       values ($1, $2, $3, $4, 999, 999, $5, $5) returning id`,
      [num, status, method === 'online' && paid ? 'captured' : 'pending', method, JSON.stringify({ fullName: 'Asha Rao', phone: '9876543210', line1: '12 MG Road', city: 'Pune', state: 'Maharashtra', pincode: '411001', email: 'asha@example.test' })],
    );
    if (method === 'online' && paid) {
      await q(`insert into transactions (order_id, amount, currency, status) values ($1, 999, 'INR', 'captured')`, [row.id]);
    }
    if (method === 'cod' && codConfirmed) {
      await q(`insert into order_status_history (order_id, event_type, from_status, to_status, actor_type) values ($1, 'status_change', 'pending', 'confirmed', 'customer')`, [row.id]);
    }
    return { id: row.id as string, number: num };
  }

  const book = (orderId: string, over: Record<string, unknown> = {}, actor = A, k = key()) =>
    svc.book(orderId, { partnerKey: 'delhivery', awb: `awb${n}x${Math.floor(Math.random() * 1e6)}`, bookedAt: at(60), itemsVerified: true, trackingUrl: 'https://track.example/abc', internalNote: 'secret-internal-note', costPaid: 87.5, ...over } as never, actor, k);
  const record = (orderId: string, expected: string, status: string, over: Record<string, unknown> = {}, actor = A, k = key()) =>
    events.record(orderId, { expectedShipmentStatus: expected, status, occurredAt: new Date().toISOString(), ...over } as never, actor, k);
  const orderStatus = async (id: string) => (await q(`select status, fulfillment_status from orders where id = $1`, [id]))[0];
  const shipment = async (id: string) => (await q(`select * from courier_shipments where order_id = $1 order by created_at desc limit 1`, [id]))[0];

  it('confirmed → pack & book → picked up → in transit → out for delivery → delivered', async () => {
    const o = await order();
    await book(o.id);
    expect(await orderStatus(o.id)).toMatchObject({ status: 'ready_to_ship' });
    expect((await shipment(o.id)).status).toBe('BOOKED');
    expect((await shipment(o.id)).provider).toBe('manual');

    await record(o.id, 'BOOKED', 'PICKED_UP');
    expect((await orderStatus(o.id)).status).toBe('shipped');
    await record(o.id, 'PICKED_UP', 'IN_TRANSIT', { location: 'Pune hub' });
    await record(o.id, 'IN_TRANSIT', 'IN_TRANSIT', { location: 'Mumbai hub' });
    expect((await orderStatus(o.id)).status).toBe('shipped');
    await record(o.id, 'IN_TRANSIT', 'OUT_FOR_DELIVERY');
    expect((await orderStatus(o.id)).status).toBe('out_for_delivery');
    await record(o.id, 'OUT_FOR_DELIVERY', 'DELIVERED', { deliveryConfirmed: true });
    expect(await orderStatus(o.id)).toMatchObject({ status: 'delivered', fulfillment_status: 'delivered' });
    expect(emitted.filter((e) => e.eventName === 'order.delivered' && e.properties.orderId === o.id)).toHaveLength(1);

    // One notification per customer-visible step: shipped (once), out for delivery, delivered.
    const outbox = await q(`select kind from shipment_notification_outbox where order_id = $1 order by created_at`, [o.id]);
    expect(outbox.map((r) => r.kind)).toEqual(['shipped', 'out_for_delivery', 'delivered']);

    const c = await customer.forOrder({ id: o.id, status: 'delivered' });
    expect(c!.shipment).toMatchObject({ status: 'DELIVERED', statusLabel: 'Delivered', courierName: 'Delhivery', trackingUrl: 'https://track.example/abc' });
    expect(c!.shipment!.events.map((e) => e.status)).toEqual(['DELIVERED', 'OUT_FOR_DELIVERY', 'IN_TRANSIT', 'IN_TRANSIT', 'PICKED_UP', 'BOOKED']);
    expect(c!.tracking).toMatchObject({ step: 'delivered', exception: null, live: false });
    const json = JSON.stringify(c);
    for (const secret of ['secret-internal-note', '87.5', ADMIN_A, 'rawPayload', 'internalNote', 'adminId']) expect(json).not.toContain(secret);
  });

  it('NDR → re-attempt → delivered, with the friendly reason for the customer', async () => {
    const o = await order();
    await book(o.id);
    await record(o.id, 'BOOKED', 'PICKED_UP');
    await record(o.id, 'PICKED_UP', 'OUT_FOR_DELIVERY');
    await expect(record(o.id, 'OUT_FOR_DELIVERY', 'NDR')).rejects.toMatchObject({ response: { code: 'NDR_REASON_REQUIRED' } });
    await record(o.id, 'OUT_FOR_DELIVERY', 'NDR', { ndrReason: 'customer_unavailable' });
    const mid = await customer.forOrder({ id: o.id, status: 'out_for_delivery' });
    expect(mid!.shipment!.statusLabel).toContain('Nobody was available');
    expect(mid!.tracking.exception).toBe('delivery_failed');
    await record(o.id, 'NDR', 'OUT_FOR_DELIVERY');
    await record(o.id, 'OUT_FOR_DELIVERY', 'DELIVERED', { deliveryConfirmed: true });
    expect((await orderStatus(o.id)).status).toBe('delivered');
    const kinds = (await q(`select kind from shipment_notification_outbox where order_id = $1 order by created_at`, [o.id])).map((r) => r.kind);
    expect(kinds).toEqual(['shipped', 'out_for_delivery', 'delivery_failed', 'out_for_delivery', 'delivered']);
  });

  it('return to origin restocks on arrival and marks the order partially returned', async () => {
    const o = await order();
    await book(o.id);
    await record(o.id, 'BOOKED', 'PICKED_UP');
    await record(o.id, 'PICKED_UP', 'RTO_INITIATED');
    await record(o.id, 'RTO_INITIATED', 'RTO_IN_TRANSIT');
    await record(o.id, 'RTO_IN_TRANSIT', 'RTO_DELIVERED');
    expect((await orderStatus(o.id)).status).toBe('partially_returned');
    expect(restocked).toContain(o.id);
    expect((await customer.forOrder({ id: o.id, status: 'partially_returned' }))!.tracking.exception).toBe('returning');
  });

  it('booking cancelled on the panel → order back to packed → re-booked (same AWB allowed again)', async () => {
    const o = await order();
    await book(o.id, { awb: 'REBOOK-123' });
    await svc.cancel(o.id, { expectedShipmentStatus: 'BOOKED', cancelledOnPanel: true, reason: 'Wrong weight' }, A, key());
    expect((await orderStatus(o.id)).status).toBe('packed');
    expect((await shipment(o.id)).status).toBe('CANCELLED');
    expect(await customer.forOrder({ id: o.id, status: 'packed' })).toMatchObject({ shipment: null, tracking: { step: 'packed' } });
    await book(o.id, { awb: 'REBOOK-123' });
    expect((await orderStatus(o.id)).status).toBe('ready_to_ship');
  });

  it('refuses to cancel a booking after pickup', async () => {
    const o = await order();
    await book(o.id);
    await record(o.id, 'BOOKED', 'PICKED_UP');
    await expect(svc.cancel(o.id, { expectedShipmentStatus: 'BOOKED', cancelledOnPanel: true, reason: 'nope' }, A, key())).rejects.toMatchObject({
      response: { message: 'Parcel already picked up — mark Return to origin instead.' },
    });
  });

  it('"already shipped" go-live records the booking and later events in one submit, validated in order', async () => {
    const o = await order({ status: 'processing' });
    await book(o.id, { initialEvents: [{ status: 'PICKED_UP', occurredAt: at(50) }, { status: 'IN_TRANSIT', occurredAt: at(40), location: 'Delhi' }] });
    expect((await shipment(o.id)).status).toBe('IN_TRANSIT');
    expect((await orderStatus(o.id)).status).toBe('shipped');

    const bad = await order();
    await expect(book(bad.id, { initialEvents: [{ status: 'IN_TRANSIT', occurredAt: at(30) }, { status: 'PICKED_UP', occurredAt: at(20) }] })).rejects.toMatchObject({
      response: { code: 'INVALID_SHIPMENT_TRANSITION' },
    });
    expect(await shipment(bad.id)).toBeUndefined();
  });

  it('two admins at once: the second, stale update is refused with the friendly 409', async () => {
    const o = await order();
    await book(o.id);
    await record(o.id, 'BOOKED', 'PICKED_UP', {}, A);
    await expect(record(o.id, 'BOOKED', 'PICKED_UP', {}, B)).rejects.toMatchObject({
      status: 409,
      response: { message: 'This order was updated by someone else a moment ago. Refresh and try again.' },
    });
    expect(await q(`select count(*)::int c from courier_tracking_events e join courier_shipments s on s.id = e.shipment_id where s.order_id = $1 and e.normalized_status = 'PICKED_UP'`, [o.id])).toEqual([{ c: 1 }]);
  });

  it('idempotency: a retried key returns the first result and never records twice; a reused key with another body is refused', async () => {
    const o = await order();
    await book(o.id);
    const k = key();
    const when = at(5);
    const first = await record(o.id, 'BOOKED', 'PICKED_UP', { occurredAt: when }, A, k);
    const again = await record(o.id, 'BOOKED', 'PICKED_UP', { occurredAt: when }, A, k);
    expect([first.replayed, again.replayed]).toEqual([false, true]);
    expect(await q(`select count(*)::int c from courier_tracking_events e join courier_shipments s on s.id = e.shipment_id where s.order_id = $1`, [o.id])).toEqual([{ c: 2 }]);
    await expect(record(o.id, 'PICKED_UP', 'IN_TRANSIT', {}, A, k)).rejects.toMatchObject({ response: { code: 'IDEMPOTENCY_KEY_REUSED' } });
  });

  it('refuses unpaid prepaid, unconfirmed COD, held orders and a duplicate AWB', async () => {
    const unpaid = await order({ paid: false });
    await expect(book(unpaid.id)).rejects.toMatchObject({ response: { code: expect.stringMatching(/PAYMENT|VERIF|UNVERIFIED/) } });
    const cod = await order({ method: 'cod', codConfirmed: false });
    await expect(book(cod.id)).rejects.toMatchObject({ response: { code: 'COD_NOT_CONFIRMED' } });
    const codOk = await order({ method: 'cod' });
    await book(codOk.id, { awb: 'COD-OK-1' });
    expect((await shipment(codOk.id))).toMatchObject({ payment_mode: 'COD', cod_amount: '999.00' });

    const held = await order();
    await q(`insert into order_holds (order_id, reason_code, placed_by) values ($1, 'address_issue', $2)`, [held.id, ADMIN_A]);
    await expect(book(held.id)).rejects.toMatchObject({ response: { code: 'ORDER_ON_HOLD' } });

    const other = await order();
    await expect(book(other.id, { awb: 'cod-ok-1' })).rejects.toMatchObject({ response: { code: 'AWB_IN_USE', meta: { orderNumber: codOk.number } } });
  });

  it('refuses an event earlier than the previous one', async () => {
    const o = await order();
    await book(o.id, { bookedAt: at(10) });
    await expect(record(o.id, 'BOOKED', 'PICKED_UP', { occurredAt: at(30) })).rejects.toMatchObject({ response: { code: 'EVENT_BEFORE_PREVIOUS' } });
  });

  it('undo: own latest update within 10 minutes; others need a super-admin correction with a reason', async () => {
    const o = await order();
    await book(o.id);
    await record(o.id, 'BOOKED', 'PICKED_UP');
    const v = await view.view(o.id, { adminId: ADMIN_A, canCorrect: false });
    const eventId = (v as any).shipment.undoableEventId;
    expect(eventId).toBeTruthy();
    await expect(events.undo(o.id, eventId, B, key())).rejects.toMatchObject({ response: { code: 'UNDO_NOT_OWN' } });
    await events.undo(o.id, eventId, A, key());
    expect((await shipment(o.id)).status).toBe('BOOKED');
    expect((await orderStatus(o.id)).status).toBe('ready_to_ship');
    // History is appended, never deleted; the customer sees only the corrected state.
    expect((await q(`select count(*)::int c from courier_tracking_events e join courier_shipments s on s.id = e.shipment_id where s.order_id = $1`, [o.id]))[0].c).toBe(3);
    expect((await customer.forOrder({ id: o.id, status: 'ready_to_ship' }))!.shipment!.events.map((e) => e.status)).toEqual(['BOOKED']);

    await record(o.id, 'BOOKED', 'PICKED_UP', {}, B);
    const latest = (await view.view(o.id, { adminId: SUPER, canCorrect: true }) as any).shipment.correctableEventId;
    await expect(events.correct(o.id, { eventId: latest, reason: 'short' }, S, key())).rejects.toBeTruthy();
    await expect(events.correct(o.id, { eventId: latest, reason: 'Wrong parcel scanned at pickup' }, A, key())).rejects.toMatchObject({ status: 403 });
    await events.correct(o.id, { eventId: latest, reason: 'Wrong parcel scanned at pickup' }, S, key());
    expect((await shipment(o.id)).status).toBe('BOOKED');
  });

  it('the outbox sends each row once, even if the job and the sweeper both try', async () => {
    const o = await order();
    await book(o.id);
    await record(o.id, 'BOOKED', 'PICKED_UP');
    const [row] = await q(`select id from shipment_notification_outbox where order_id = $1`, [o.id]);
    const before = sent.length;
    expect(await notifier.send(row.id)).toBe('sent');
    expect(await notifier.send(row.id)).toBe('claimed_elsewhere');
    expect(sent.length).toBe(before + 1);
    expect((await q(`select status from shipment_notification_outbox where id = $1`, [row.id]))[0].status).toBe('sent');
  });

  it('admin list: AWB search, partner and courier-status filters, and the live booking per row (joined and count queries)', async () => {
    const o = await order();
    await book(o.id, { awb: 'FINDME-777', partnerKey: 'dtdc' });
    const other = await order();
    const list = new OrdersAdminRepository({ db: (svc as any).repo.db } as never);
    const byAwb = await list.list({ search: 'findme-777', includeCourier: true });
    expect(byAwb.total).toBe(1);
    expect(byAwb.rows.map((r: any) => r.id)).toEqual([o.id]);
    expect(byAwb.rows[0].courierShipment).toMatchObject({ provider: 'manual', status: 'BOOKED', trackingId: 'FINDME-777', carrierName: 'DTDC', carrierId: 'dtdc' });
    const byPartner = await list.list({ courierPartner: 'dtdc', courierStatus: 'BOOKED', includeCourier: true });
    expect(byPartner.rows.map((r: any) => r.id)).toContain(o.id);
    expect(byPartner.rows.map((r: any) => r.id)).not.toContain(other.id);
    expect((await list.list({ search: 'KJ-NOPE-1', includeCourier: true })).total).toBe(0);
    // Flag off: courier_shipments is not read at all (no column, no AWB match, filters ignored).
    const off = await list.list({ search: 'findme-777' });
    expect(off.total).toBe(0);
    const plain = await list.list({ courierPartner: 'dtdc' });
    expect(plain.rows.every((r: any) => r.courierShipment === null)).toBe(true);
  });

  it('with the flag off every endpoint looks absent and customers get the legacy payload', async () => {
    const o = await order();
    flagOn = false;
    await expect(book(o.id)).rejects.toMatchObject({ status: 404 });
    expect(await customer.forOrder({ id: o.id, status: 'confirmed' })).toBeNull();
    expect(await view.view(o.id, { adminId: ADMIN_A, canCorrect: false })).toEqual({ enabled: false });
  });

  it('a product_manager-style actor without the correction permission cannot edit after pickup', async () => {
    const o = await order();
    await book(o.id);
    await record(o.id, 'BOOKED', 'PICKED_UP');
    await expect(svc.edit(o.id, { expectedShipmentStatus: 'PICKED_UP', partnerReference: 'x' }, A, key())).rejects.toMatchObject({ status: 403 });
    await svc.edit(o.id, { expectedShipmentStatus: 'PICKED_UP', partnerReference: 'REF-9', reason: 'Partner reference was missing' }, S, key());
    expect((await q(`select partner_reference from manual_shipment_details d join courier_shipments s on s.id = d.shipment_id where s.order_id = $1`, [o.id]))[0].partner_reference).toBe('REF-9');
  });
});

void vi;
