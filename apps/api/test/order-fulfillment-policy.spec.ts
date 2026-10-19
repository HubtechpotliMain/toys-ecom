import { describe, expect, it } from 'vitest';
import { PgDialect, QueryBuilder } from 'drizzle-orm/pg-core';
import { eq } from 'drizzle-orm';
import { orders, users } from '@repo/database';
import {
  adminTransitionBlocker,
  allowedAdminTransitions,
  assessFulfillment,
  codCollectionBlocker,
  derivePaymentState,
  isPaymentSettled,
  type PaymentEvidence,
} from '../src/modules/orders/fulfillment/order-fulfillment-policy';
import { canTransitionStatus, getAllowedTransitions } from '../src/modules/orders/order-engine/order-lifecycle';
import {
  codConfirmedSql,
  istDayStart,
  parseIstDateBound,
  paymentSettledSql,
  refundPendingSql,
  rtoShipmentSql,
  verifiedCaptureSql,
  viewCondition,
} from '../src/modules/orders/fulfillment/order-views.sql';

const verified: PaymentEvidence = { verifiedCapture: true, codConfirmed: false };
const unverified: PaymentEvidence = { verifiedCapture: false, codConfirmed: false };
const codOk: PaymentEvidence = { verifiedCapture: false, codConfirmed: true };

const prepaid = (status: string, paymentStatus: string) => ({ status, paymentStatus, paymentMethod: 'online' });
const cod = (status: string, paymentStatus = 'pending') => ({ status, paymentStatus, paymentMethod: 'cod' });

describe('fulfillment eligibility', () => {
  it('includes a verified prepaid order that is confirmed', () => {
    const a = assessFulfillment(prepaid('confirmed', 'captured'), verified);
    expect(a).toMatchObject({ eligible: true, paymentState: 'paid', stage: 'to_process', nextAction: 'begin_processing' });
  });

  it('excludes a prepaid order whose payment is pending', () => {
    const a = assessFulfillment(prepaid('pending', 'pending'), unverified);
    expect(a.eligible).toBe(false);
    expect(a.paymentState).toBe('payment_pending');
    expect(a.stage).toBe('awaiting_payment');
    expect(a.blocker?.code).toBe('PAYMENT_PENDING');
  });

  it('excludes a prepaid order whose payment failed', () => {
    const a = assessFulfillment(prepaid('failed', 'failed'), unverified);
    expect(a.eligible).toBe(false);
    expect(a.paymentState).toBe('payment_failed');
    expect(a.nextAction).toBe('investigate_payment_failure');
  });

  it('excludes "captured" without a matching verified gateway transaction (mismatched/unverified payment)', () => {
    const a = assessFulfillment(prepaid('confirmed', 'captured'), unverified);
    expect(a.eligible).toBe(false);
    expect(a.paymentState).toBe('verification_required');
    expect(a.blocker?.code).toBe('PAYMENT_UNVERIFIED');
  });

  it('excludes an order an admin moved to confirmed without any payment (the production bypass)', () => {
    const a = assessFulfillment(prepaid('confirmed', 'pending'), unverified);
    expect(a.eligible).toBe(false);
    expect(a.paymentState).toBe('verification_required');
    expect(a.nextAction).toBe('verify_payment');
  });

  it('includes a COD order the customer confirmed', () => {
    const a = assessFulfillment(cod('confirmed'), codOk);
    expect(a).toMatchObject({ eligible: true, paymentState: 'cod_confirmed', stage: 'to_process' });
  });

  it('never infers COD confirmation from the payment method alone', () => {
    const a = assessFulfillment(cod('confirmed'), { verifiedCapture: false, codConfirmed: false });
    expect(a.eligible).toBe(false);
    expect(a.paymentState).toBe('cod_confirmation_required');
    expect(a.blocker?.code).toBe('COD_NOT_CONFIRMED');
  });

  it('excludes cancelled and refunded orders even when paid', () => {
    expect(assessFulfillment(prepaid('cancelled', 'captured'), verified).eligible).toBe(false);
    expect(assessFulfillment(prepaid('refunded', 'refunded'), unverified).stage).toBe('refunded');
    expect(assessFulfillment(cod('cancelled'), codOk).stage).toBe('cancelled');
  });

  it('places shipped and delivered orders in their own stage, not the queue', () => {
    const shipped = assessFulfillment(prepaid('shipped', 'captured'), verified);
    expect(shipped).toMatchObject({ eligible: false, stage: 'in_transit', nextAction: 'track_shipment', blocker: null });
    const delivered = assessFulfillment(cod('delivered'), codOk);
    expect(delivered.stage).toBe('delivered');
    expect(delivered.paymentState).toBe('cod_collection_unrecorded');
    expect(delivered.nextAction).toBe('record_cod_collection');
  });

  it('flags an unpaid prepaid order that was delivered as a payment issue', () => {
    const a = assessFulfillment(prepaid('delivered', 'pending'), unverified);
    expect(a.stage).toBe('payment_issue');
    expect(a.paymentState).toBe('verification_required');
  });

  it('derives the next shipment action from shipment facts', () => {
    const order = prepaid('ready_to_ship', 'captured');
    expect(assessFulfillment(order, verified, null).nextAction).toBe('create_shipment');
    expect(assessFulfillment(order, verified, { shiprocketShipmentId: '1' }).nextAction).toBe('assign_courier');
    expect(assessFulfillment(order, verified, { shiprocketShipmentId: '1', awbCode: 'A' }).nextAction).toBe('print_label');
    expect(
      assessFulfillment(order, verified, { shiprocketShipmentId: '1', awbCode: 'A', labelUrl: 'u' }).nextAction,
    ).toBe('mark_shipped');
  });

  it('treats returns-workflow statuses as out of the queue', () => {
    expect(assessFulfillment(prepaid('partially_returned', 'captured'), verified).stage).toBe('returns');
  });

  it('shows a requested refund as pending until it settles', () => {
    const pending = { ...verified, refundPending: true };
    expect(derivePaymentState(prepaid('confirmed', 'captured'), pending)).toBe('refund_pending');
    expect(derivePaymentState(prepaid('refunded', 'refunded'), pending)).toBe('refunded');
  });

  it('reports refunded payment, authorized-not-captured and COD collected distinctly', () => {
    expect(derivePaymentState(prepaid('refunded', 'refunded'), unverified)).toBe('refunded');
    expect(derivePaymentState(prepaid('pending', 'authorized'), unverified)).toBe('payment_authorized');
    expect(derivePaymentState(cod('delivered', 'captured'), codOk)).toBe('cod_collected');
    expect(isPaymentSettled(prepaid('pending', 'authorized'), unverified)).toBe(false);
  });
});

describe('admin manual transitions', () => {
  const block = (order: Parameters<typeof adminTransitionBlocker>[0], evidence: PaymentEvidence, to: string) =>
    adminTransitionBlocker(order, evidence, to, canTransitionStatus);

  it('refuses to confirm an order by hand (no manual payment bypass)', () => {
    expect(block(prepaid('pending', 'pending'), unverified, 'confirmed')?.code).toBe('TRANSITION_NOT_MANUAL');
    expect(block(cod('pending'), unverified, 'confirmed')?.code).toBe('TRANSITION_NOT_MANUAL');
  });

  it('refuses refunded/cancelled through the status endpoint', () => {
    expect(block(prepaid('confirmed', 'captured'), verified, 'refunded')?.code).toBe('TRANSITION_NOT_MANUAL');
    expect(block(prepaid('confirmed', 'captured'), verified, 'cancelled')?.code).toBe('TRANSITION_NOT_MANUAL');
  });

  it('refuses dispatch of an unpaid prepaid order', () => {
    expect(block(prepaid('confirmed', 'pending'), unverified, 'processing')?.code).toBe('PAYMENT_UNVERIFIED');
    expect(block(prepaid('shipped', 'pending'), unverified, 'delivered')?.code).toBe('PAYMENT_UNVERIFIED');
  });

  it('refuses to ship a cancelled order (lifecycle)', () => {
    expect(block(prepaid('cancelled', 'captured'), verified, 'delivered')?.code).toBe('INVALID_TRANSITION');
    expect(block(prepaid('cancelled', 'captured'), verified, 'shipped')?.code).toBe('TRANSITION_NOT_MANUAL');
  });

  it('allows the next fulfillment step on a settled order', () => {
    expect(block(prepaid('confirmed', 'captured'), verified, 'processing')).toBeNull();
    expect(block(cod('shipped'), codOk, 'delivered')).toBeNull();
  });

  it('keeps packing, courier and dispatch states behind their own workflows', () => {
    for (const to of ['packed', 'ready_to_ship', 'shipped', 'out_for_delivery']) {
      expect(block(prepaid('processing', 'captured'), verified, to)?.code, to).toBe('TRANSITION_NOT_MANUAL');
    }
    expect(block(prepaid('processing', 'captured'), verified, 'packed')?.message).toMatch(/packing/i);
    expect(block(prepaid('confirmed', 'captured'), verified, 'processing')).toBeNull();
  });

  it('offers only valid, settled targets', () => {
    const settled = allowedAdminTransitions(prepaid('confirmed', 'captured'), verified, getAllowedTransitions('confirmed'), canTransitionStatus);
    expect(settled).toEqual(['processing']);
    const shipped = allowedAdminTransitions(prepaid('shipped', 'captured'), verified, getAllowedTransitions('shipped'), canTransitionStatus);
    expect(shipped).toEqual(['delivered']);
    const unpaid = allowedAdminTransitions(prepaid('pending', 'pending'), unverified, getAllowedTransitions('pending'), canTransitionStatus);
    expect(unpaid).toEqual([]);
  });
});

describe('COD collection', () => {
  const delivered = { ...cod('delivered'), totalAmount: '508.00' };

  it('may be recorded only on a delivered, customer-confirmed COD order for the full total', () => {
    expect(codCollectionBlocker(delivered, codOk, 508)).toBeNull();
    expect(codCollectionBlocker({ ...delivered, status: 'completed' }, codOk, 508)).toBeNull();
    expect(codCollectionBlocker(delivered, codOk, 507.99)?.code).toBe('COD_AMOUNT_MISMATCH');
    expect(codCollectionBlocker(delivered, codOk, Number.NaN)?.code).toBe('COD_AMOUNT_MISMATCH');
    expect(codCollectionBlocker({ ...delivered, status: 'shipped' }, codOk)?.code).toBe('COD_NOT_DELIVERED');
    expect(codCollectionBlocker(delivered, unverified)?.code).toBe('COD_NOT_CONFIRMED');
    expect(codCollectionBlocker({ ...delivered, paymentStatus: 'captured' }, codOk)?.code).toBe('COD_ALREADY_COLLECTED');
    expect(codCollectionBlocker({ ...prepaid('delivered', 'pending'), totalAmount: '508' }, verified)?.code).toBe('NOT_COD');
  });

  it('reads as collected with nothing left to do once recorded', () => {
    const a = assessFulfillment(cod('delivered', 'captured'), codOk);
    expect(a.paymentState).toBe('cod_collected');
    expect(a.nextAction).toBe('none');
  });
});

describe('order view SQL', () => {
  const render = (view: Parameters<typeof viewCondition>[0], stage?: Parameters<typeof viewCondition>[1]) =>
    new PgDialect().sqlToQuery(viewCondition(view, stage)!).sql;

  it('the fulfillment queue requires payment evidence, not a status', () => {
    const q = render('queue');
    expect(q).toContain('from transactions vt');
    expect(q).toContain("vt.status = 'captured'");
    expect(q).toContain('abs(vt.amount - "orders"."total_amount") <= 0.5');
    expect(q).toContain("ch.actor_type <> 'admin'");
    expect(q).toMatch(/"orders"."status" in \(/);
  });

  it('a queue stage narrows statuses but keeps the evidence', () => {
    const q = new PgDialect().sqlToQuery(viewCondition('queue', 'ready_to_ship')!);
    expect(q.params).toContain('ready_to_ship');
    expect(q.params).not.toContain('confirmed');
    expect(q.sql).toContain('from transactions vt');
  });

  it('payment issues are the non-closed orders without settled payment', () => {
    const q = render('payment_issues');
    expect(q).toContain('not in');
    expect(q).toContain('not (case when');
  });

  it('never binds a raw Date (postgres.js rejects untyped Date parameters)', () => {
    const q = new PgDialect().sqlToQuery(viewCondition('delivered_today', undefined, new Date('2026-10-18T10:00:00Z'))!);
    expect(q.params.some((p) => p instanceof Date)).toBe(false);
    expect(q.params).toContain('2026-10-17T18:30:00.000Z');
    expect(q.sql).toContain('::timestamptz');
  });

  it('all has no condition', () => {
    expect(viewCondition('all')).toBeUndefined();
  });
});

describe('evidence SQL is correlated correctly in every query shape', () => {
  // Drizzle drops the table qualifier from columns that are direct chunks of a
  // selected SQL fragment when the query has a single table. Inside a correlated
  // subquery that turned `order_id = "orders"."id"` into `order_id = "id"`, which
  // binds to the subquery's own table and matches nothing — every order read as
  // unverified in the detail page and in the packing/shipment guards, while the
  // list (which joins) looked right.
  const single = (field: unknown) =>
    new QueryBuilder().select({ v: field as never }).from(orders).toSQL().sql;
  const joined = (field: unknown) =>
    new QueryBuilder().select({ v: field as never }).from(orders).leftJoin(users, eq(orders.userId, users.id)).toSQL().sql;

  const fragments = {
    verifiedCaptureSql,
    codConfirmedSql,
    refundPendingSql,
    rtoShipmentSql,
    paymentSettledSql,
  };

  for (const [name, fragment] of Object.entries(fragments)) {
    it(`${name} references the outer order by its qualified id (single table and join)`, () => {
      for (const sqlText of [single(fragment), joined(fragment)]) {
        expect(sqlText).toContain('"orders"."id"');
        // No bare `= "id"` / `= "payment_method"` style correlation left behind.
        expect(sqlText).not.toMatch(/order_id\s*=\s*"id"/);
        expect(sqlText).not.toMatch(/\(\s*"payment_(status|method)"\s*=/);
      }
    });
  }
});

describe('IST day boundaries', () => {
  it('starts the business day at 00:00 IST (18:30 UTC the previous day)', () => {
    expect(istDayStart(new Date('2026-10-18T10:00:00Z')).toISOString()).toBe('2026-10-17T18:30:00.000Z');
    // 23:00 UTC on the 17th is already 04:30 IST on the 18th.
    expect(istDayStart(new Date('2026-10-17T23:00:00Z')).toISOString()).toBe('2026-10-17T18:30:00.000Z');
    expect(istDayStart(new Date('2026-10-17T18:29:59Z')).toISOString()).toBe('2026-10-16T18:30:00.000Z');
  });

  it('makes a date filter inclusive of the whole IST day', () => {
    expect(parseIstDateBound('2026-10-17', 'from')?.toISOString()).toBe('2026-10-16T18:30:00.000Z');
    expect(parseIstDateBound('2026-10-17', 'to')?.toISOString()).toBe('2026-10-17T18:29:59.999Z');
    expect(parseIstDateBound('', 'to')).toBeUndefined();
    expect(parseIstDateBound('nonsense', 'to')).toBeUndefined();
  });
});
