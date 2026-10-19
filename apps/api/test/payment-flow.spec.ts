import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckoutService } from '../src/modules/checkout/checkout.service';
import { PaymentsService } from '../src/modules/payments/payments.service';
import { OrderEngineService } from '../src/modules/orders/order-engine/order-engine.service';

/**
 * End-to-end unit coverage of the online-payment lifecycle with the database,
 * Cashfree, Redis and every side-effect service replaced by in-memory fakes.
 * The OrderEngineService is real so the order-lifecycle rules are exercised.
 *
 * Scenario under test — the production "error while paying" report:
 *   1. shopper closes the Cashfree modal (or the payment fails)
 *   2. Cashfree's PAYMENT_USER_DROPPED / FAILED webhook (or our verify poll)
 *      moves the order to `failed` and releases the stock reservation
 *   3. shopper presses "Retry payment" and pays successfully
 *   4. confirmation must succeed, stock must be held again, and the webhook
 *      that follows must be a no-op
 */

type Order = Record<string, unknown> & {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  userId: string | null;
  guestId: string | null;
  guestPhone: string | null;
  paymentMethod: string;
  totalAmount: string;
  currency: string;
  couponId: string | null;
  shippingAddress: Record<string, unknown>;
};

type Txn = {
  id: string;
  orderId: string;
  cashfreeOrderId: string;
  amount: string;
  currency: string;
  status: string;
  createdAt: Date;
};

function makeWorld() {
  const order: Order = {
    id: 'order-1',
    orderNumber: 'KJ1001',
    status: 'pending',
    paymentStatus: 'pending',
    fulfillmentStatus: 'unfulfilled',
    userId: 'user-1',
    guestId: null,
    guestPhone: null,
    paymentMethod: 'online',
    totalAmount: '1499.00',
    currency: 'INR',
    couponId: null,
    shippingAddress: { phone: '9876543210' },
    discountAmount: '0.00',
  };
  const items = [{ orderId: 'order-1', variantId: 'v-1', quantity: 2, reservedQuantity: 2 }];
  const history: Array<Record<string, unknown>> = [];
  const txns: Txn[] = [];
  const webhooks = new Map<string, { processedAt: Date | null }>();
  let reservationHeld = true;
  let txnSeq = 0;

  const ordersRepo = {
    findById: vi.fn(async (id: string) => (id === order.id ? [{ ...order }] : [])),
    update: vi.fn(async (_id: string, patch: Record<string, unknown>) => {
      Object.assign(order, patch);
      return [order];
    }),
    // Mirrors the SQL: UPDATE ... WHERE id = $1 AND status = $2.
    updateIfStatus: vi.fn(async (_id: string, expected: string, patch: Record<string, unknown>) => {
      if (order.status !== expected) return [];
      Object.assign(order, patch);
      return [order];
    }),
    addStatusHistory: vi.fn(async (row: Record<string, unknown>) => {
      history.push(row);
      return [row];
    }),
    claimPaymentCapture: vi.fn(async () => {
      // Mirrors the SQL: conditional single-row UPDATE.
      if (order.paymentStatus === 'captured') return [];
      if (!['pending', 'failed'].includes(order.status)) return [];
      order.paymentStatus = 'captured';
      order.status = 'confirmed';
      return [order];
    }),
    applyPaymentMethodCharges: vi.fn(async (_id: string, paymentMethod: string, codFee: number, opts: { onlyIfMethod?: string } = {}) => {
      // Mirrors the SQL: swap the stored fee inside total_amount, unpaid orders only.
      if (order.paymentStatus === 'captured') return [];
      if (!['pending', 'failed'].includes(order.status)) return [];
      if (opts.onlyIfMethod && order.paymentMethod !== opts.onlyIfMethod) return [];
      const previous = Number((order as { codFee?: string }).codFee ?? 0);
      order.totalAmount = (Number(order.totalAmount) - previous + codFee).toFixed(2);
      (order as { codFee?: string }).codFee = codFee.toFixed(2);
      order.paymentMethod = paymentMethod;
      return [order];
    }),
    clearItemsReserved: vi.fn(async () => {
      for (const i of items) i.reservedQuantity = 0;
    }),
    updateItemsReserved: vi.fn(async () => {
      for (const i of items) i.reservedQuantity = i.quantity;
    }),
    getItems: vi.fn(async () => items),
    getStatusHistory: vi.fn(async () => history),
  };

  const inventoryLock = {
    commitForOrder: vi.fn(async () => {
      const had = reservationHeld;
      reservationHeld = false;
      return had;
    }),
    releaseForOrder: vi.fn(async () => {
      const had = reservationHeld;
      reservationHeld = false;
      return had ? 1 : 0;
    }),
    reserveForOrder: vi.fn(async () => {
      reservationHeld = true;
      return new Date(Date.now() + 30 * 60_000);
    }),
    hasActiveReservation: vi.fn(async () => reservationHeld),
  };

  const paymentsRepo = {
    createTransaction: vi.fn(async (d: Partial<Txn>) => {
      const txn: Txn = {
        id: `txn-${++txnSeq}`,
        orderId: d.orderId!,
        cashfreeOrderId: d.cashfreeOrderId!,
        amount: d.amount!,
        currency: d.currency!,
        status: d.status ?? 'pending',
        createdAt: new Date(Date.now() + txnSeq),
      };
      txns.push(txn);
      return [txn];
    }),
    findByOrder: vi.fn(async (orderId: string) =>
      txns
        .filter((t) => t.orderId === orderId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 1),
    ),
    findByCashfreeOrder: vi.fn(async (id: string) => txns.filter((t) => t.cashfreeOrderId === id)),
    updateTransaction: vi.fn(async (id: string, patch: Partial<Txn>) => {
      const t = txns.find((x) => x.id === id)!;
      Object.assign(t, patch);
      return [t];
    }),
    logPayment: vi.fn(async () => undefined),
    saveWebhook: vi.fn(async (d: { eventId: string }) => {
      webhooks.set(d.eventId, { processedAt: null });
      return [d];
    }),
    findWebhook: vi.fn(async (eventId: string) => {
      const w = webhooks.get(eventId);
      return w ? [{ eventId, processedAt: w.processedAt }] : [];
    }),
    markWebhookProcessed: vi.fn(async (eventId: string) => {
      webhooks.get(eventId)!.processedAt = new Date();
    }),
  };

  const notifications = {
    sendPaymentFailed: vi.fn(async () => undefined),
    sendOrderConfirmed: vi.fn(async () => undefined),
  };
  const queue = {
    registerWorker: vi.fn(),
    addJob: vi.fn(async () => true),
  };
  const noop = () => vi.fn(async () => undefined);
  const engine = new OrderEngineService(ordersRepo as never);

  const checkout = new CheckoutService(
    { clearCart: noop(), previewCart: noop(), previewBuyNowCart: noop(), updateMeta: noop() } as never,
    ordersRepo as never,
    engine,
    inventoryLock as never,
    { incrementUsage: noop(), recordUsage: noop(), findByCode: noop() } as never,
    { estimateDelivery: noop() } as never,
    { allocateForOrder: noop() } as never,
    { getFeatureFlags: vi.fn(async () => []) } as never,
    { generate: noop() } as never,
    notifications as never,
    { awardForOrder: noop() } as never,
    { recordPurchaseForOrder: noop() } as never,
    { emit: vi.fn() } as never,
    { emit: vi.fn() } as never,
    { emit: vi.fn() } as never,
    { checkoutVelocity: vi.fn(async () => ({ allow: true })), couponVelocity: vi.fn(async () => ({ allow: true })) } as never,
    queue as never,
    { db: {} } as never,
  );

  const config = {
    corsOrigins: ['https://shop.example'],
    apiUrl: 'https://api.example/v1',
    cashfree: {
      appId: 'app',
      secretKey: 'secret',
      env: 'sandbox',
      webhookSecret: 'whsec',
      baseUrl: 'https://sandbox.cashfree.com/pg',
    },
  };

  const payments = new PaymentsService(
    paymentsRepo as never,
    ordersRepo as never,
    engine,
    checkout,
    config as never,
    { paymentVelocity: vi.fn(async () => ({ allow: true })) } as never,
    { processRefund: noop() } as never,
  );

  return {
    order,
    items,
    txns,
    history,
    ordersRepo,
    paymentsRepo,
    inventoryLock,
    notifications,
    checkout,
    payments,
    reservationHeld: () => reservationHeld,
  };
}

function cashfreeResponse(body: Record<string, unknown>, ok = true) {
  return { ok, status: ok ? 200 : 400, json: async () => body } as unknown as Response;
}

function webhookBody(type: string, cfOrderId: string, payment: Record<string, unknown>) {
  return {
    type,
    event_id: `${type}:${cfOrderId}:${String(payment.cf_payment_id ?? '')}`,
    data: {
      order: { order_id: cfOrderId, order_amount: 1499, order_currency: 'INR' },
      payment: { payment_amount: 1499, payment_currency: 'INR', ...payment },
    },
  };
}

describe('online payment lifecycle', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('confirms a paid order that had previously been marked failed', async () => {
    const w = makeWorld();
    w.order.status = 'failed';
    // The reservation was released when the order failed.
    await w.inventoryLock.releaseForOrder(w.order.id);
    await w.inventoryLock.reserveForOrder(w.order.id, []);

    await expect(w.checkout.confirmPaidOrder(w.order.id)).resolves.toBeDefined();
    expect(w.order.status).toBe('confirmed');
    expect(w.order.paymentStatus).toBe('captured');
    expect(w.inventoryLock.commitForOrder).toHaveBeenCalledWith(w.order.id);
    // The lifecycle record must show the real origin state, not a fabricated one.
    const capture = w.history.find((h) => h.paymentStatusTo === 'captured');
    expect(capture?.fromStatus).toBe('failed');
    expect(capture?.toStatus).toBe('confirmed');
  });

  it('re-reserves stock and reopens a failed order when payment is retried', async () => {
    const w = makeWorld();
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(cashfreeResponse({ payment_session_id: 'sess_1', order_id: 'cf_KJ1001' }));

    // First attempt fails via the verify poll.
    await w.payments.createPaymentSession(w.order.id, 'user-1');
    fetchMock.mockResolvedValueOnce(cashfreeResponse({ order_status: 'FAILED' }));
    const failed = await w.payments.verifyPayment(w.order.id, 'user-1');
    expect(failed.status).toBe('failed');
    expect(w.order.status).toBe('failed');
    expect(w.reservationHeld()).toBe(false);

    // Retry: a new session must be issued, stock must be held again, and the
    // order must be back in `pending` so a capture can confirm it.
    fetchMock.mockResolvedValueOnce(cashfreeResponse({ payment_session_id: 'sess_2', order_id: 'cf_KJ1001_r' }));
    const session = await w.payments.createPaymentSession(w.order.id, 'user-1');
    expect(session.paymentSessionId).toBe('sess_2');
    expect(session.cashfreeOrderId).toMatch(/^cf_KJ1001_r\d+$/);
    expect(w.inventoryLock.reserveForOrder).toHaveBeenCalledWith(
      w.order.id,
      [{ variantId: 'v-1', quantity: 2 }],
    );
    expect(w.reservationHeld()).toBe(true);
    expect(w.order.status).toBe('pending');
    expect(w.items[0]!.reservedQuantity).toBe(2);

    // The retried payment succeeds via webhook.
    const body = webhookBody('PAYMENT_SUCCESS_WEBHOOK', session.cashfreeOrderId, {
      payment_status: 'SUCCESS',
      cf_payment_id: 'pay_2',
      payment_group: 'upi',
    });
    const result = await w.payments.handleWebhook(body, 'sig', JSON.stringify(body));
    expect(result.processed).toBe(false); // invalid signature is rejected...
    expect(w.order.paymentStatus).toBe('pending'); // ...and never confirms the order

    vi.spyOn(w.payments, 'verifyWebhookSignature').mockReturnValue(true);
    const ok = await w.payments.handleWebhook(body, 'sig', JSON.stringify(body));
    expect(ok.processed).toBe(true);
    expect(w.order.status).toBe('confirmed');
    expect(w.order.paymentStatus).toBe('captured');
    expect(w.inventoryLock.commitForOrder).toHaveBeenCalledTimes(1);
    expect(w.reservationHeld()).toBe(false);
  });

  it('refuses to reopen a failed order whose stock is gone', async () => {
    const w = makeWorld();
    w.order.status = 'failed';
    await w.inventoryLock.releaseForOrder(w.order.id);
    w.inventoryLock.reserveForOrder.mockRejectedValueOnce(new Error('Insufficient stock'));
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(cashfreeResponse({ payment_session_id: 'x' }));

    await expect(w.payments.createPaymentSession(w.order.id, 'user-1')).rejects.toThrow(/no longer in stock/i);
    expect(w.order.status).toBe('failed');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('ignores a late USER_DROPPED webhook for an attempt the shopper already superseded', async () => {
    const w = makeWorld();
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(cashfreeResponse({ payment_session_id: 'sess_1' }));
    vi.spyOn(w.payments, 'verifyWebhookSignature').mockReturnValue(true);

    const first = await w.payments.createPaymentSession(w.order.id, 'user-1');
    fetchMock.mockResolvedValueOnce(cashfreeResponse({ payment_session_id: 'sess_2' }));
    const second = await w.payments.createPaymentSession(w.order.id, 'user-1');
    expect(second.cashfreeOrderId).not.toBe(first.cashfreeOrderId);

    // Cashfree's drop notification for attempt #1 arrives while attempt #2 is
    // in the shopper's UPI app. It must not release the stock or fail the order.
    const dropped = webhookBody('PAYMENT_USER_DROPPED_WEBHOOK', first.cashfreeOrderId, {
      payment_status: 'USER_DROPPED',
      cf_payment_id: 'pay_1',
    });
    const res = await w.payments.handleWebhook(dropped, 'sig', JSON.stringify(dropped));
    expect(res.processed).toBe(true);
    expect(w.order.status).toBe('pending');
    expect(w.reservationHeld()).toBe(true);
    expect(w.txns.find((t) => t.cashfreeOrderId === first.cashfreeOrderId)?.status).toBe('user_dropped');
    expect(w.notifications.sendPaymentFailed).not.toHaveBeenCalled();

    // Attempt #2 then succeeds.
    const paid = webhookBody('PAYMENT_SUCCESS_WEBHOOK', second.cashfreeOrderId, {
      payment_status: 'SUCCESS',
      cf_payment_id: 'pay_2',
    });
    await w.payments.handleWebhook(paid, 'sig', JSON.stringify(paid));
    expect(w.order.status).toBe('confirmed');
    expect(w.order.paymentStatus).toBe('captured');
  });

  it('does not email "payment failed" when the shopper merely closed the window', async () => {
    const w = makeWorld();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(cashfreeResponse({ payment_session_id: 'sess_1' }));
    vi.spyOn(w.payments, 'verifyWebhookSignature').mockReturnValue(true);
    const s = await w.payments.createPaymentSession(w.order.id, 'user-1');

    const dropped = webhookBody('PAYMENT_USER_DROPPED_WEBHOOK', s.cashfreeOrderId, {
      payment_status: 'USER_DROPPED',
      cf_payment_id: 'pay_1',
    });
    await w.payments.handleWebhook(dropped, 'sig', JSON.stringify(dropped));
    expect(w.order.status).toBe('failed');
    expect(w.reservationHeld()).toBe(false);
    expect(w.notifications.sendPaymentFailed).not.toHaveBeenCalled();

    const failed = webhookBody('PAYMENT_FAILED_WEBHOOK', s.cashfreeOrderId, {
      payment_status: 'FAILED',
      cf_payment_id: 'pay_1b',
    });
    await w.payments.handleWebhook(failed, 'sig', JSON.stringify(failed));
    // Already failed: nothing to release twice, no duplicate notification storm.
    expect(w.inventoryLock.releaseForOrder).toHaveBeenCalledTimes(1);
  });

  it('processes a duplicate success webhook exactly once', async () => {
    const w = makeWorld();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(cashfreeResponse({ payment_session_id: 'sess_1' }));
    vi.spyOn(w.payments, 'verifyWebhookSignature').mockReturnValue(true);
    const s = await w.payments.createPaymentSession(w.order.id, 'user-1');
    const body = webhookBody('PAYMENT_SUCCESS_WEBHOOK', s.cashfreeOrderId, {
      payment_status: 'SUCCESS',
      cf_payment_id: 'pay_1',
    });

    const first = await w.payments.handleWebhook(body, 'sig', JSON.stringify(body));
    const second = await w.payments.handleWebhook(body, 'sig', JSON.stringify(body));
    expect(first.processed).toBe(true);
    expect(second).toEqual({ processed: false, reason: 'duplicate' });
    expect(w.inventoryLock.commitForOrder).toHaveBeenCalledTimes(1);
    expect(w.history.filter((h) => h.paymentStatusTo === 'captured')).toHaveLength(1);
  });

  it('is safe when the verify poll and the webhook race to confirm', async () => {
    const w = makeWorld();
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(cashfreeResponse({ payment_session_id: 'sess_1' }));
    vi.spyOn(w.payments, 'verifyWebhookSignature').mockReturnValue(true);
    const s = await w.payments.createPaymentSession(w.order.id, 'user-1');
    fetchMock.mockResolvedValue(cashfreeResponse({ order_status: 'PAID', order_amount: 1499, order_currency: 'INR' }));
    const body = webhookBody('PAYMENT_SUCCESS_WEBHOOK', s.cashfreeOrderId, {
      payment_status: 'SUCCESS',
      cf_payment_id: 'pay_1',
    });

    const [poll, hook] = await Promise.all([
      w.payments.verifyPayment(w.order.id, 'user-1'),
      w.payments.handleWebhook(body, 'sig', JSON.stringify(body)),
    ]);
    expect(poll.paymentStatus).toBe('captured');
    expect(hook.processed).toBe(true);
    expect(w.inventoryLock.commitForOrder).toHaveBeenCalledTimes(1);
    expect(w.order.status).toBe('confirmed');
  });

  it('refuses to confirm when Cashfree reports a different amount', async () => {
    const w = makeWorld();
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(cashfreeResponse({ payment_session_id: 'sess_1' }));
    await w.payments.createPaymentSession(w.order.id, 'user-1');
    fetchMock.mockResolvedValueOnce(cashfreeResponse({ order_status: 'PAID', order_amount: 99, order_currency: 'INR' }));
    const res = await w.payments.verifyPayment(w.order.id, 'user-1');
    expect(res.status).toBe('pending');
    expect(w.order.paymentStatus).toBe('pending');
  });

  it('turns a gateway timeout into an actionable error instead of a 500', async () => {
    const w = makeWorld();
    const abort = new Error('This operation was aborted');
    abort.name = 'AbortError';
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(abort);
    await expect(w.payments.createPaymentSession(w.order.id, 'user-1')).rejects.toMatchObject({
      status: 503,
    });
    expect(w.txns).toHaveLength(0);
  });

  it('reports a still-pending payment as pending when Cashfree cannot be reached', async () => {
    const w = makeWorld();
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(cashfreeResponse({ payment_session_id: 'sess_1' }));
    await w.payments.createPaymentSession(w.order.id, 'user-1');
    fetchMock.mockRejectedValueOnce(new Error('network down'));
    const res = await w.payments.verifyPayment(w.order.id, 'user-1');
    expect(res.status).toBe('pending');
    expect(w.order.status).toBe('pending');
  });

  it('never marks a cancelled order paid, even on a valid capture', async () => {
    const w = makeWorld();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(cashfreeResponse({ payment_session_id: 'sess_1' }));
    vi.spyOn(w.payments, 'verifyWebhookSignature').mockReturnValue(true);
    const s = await w.payments.createPaymentSession(w.order.id, 'user-1');
    w.order.status = 'cancelled';
    const body = webhookBody('PAYMENT_SUCCESS_WEBHOOK', s.cashfreeOrderId, {
      payment_status: 'SUCCESS',
      cf_payment_id: 'pay_1',
    });
    await w.payments.handleWebhook(body, 'sig', JSON.stringify(body));
    expect(w.order.status).toBe('cancelled');
    expect(w.order.paymentStatus).toBe('pending');
    expect(w.inventoryLock.commitForOrder).not.toHaveBeenCalled();
  });

  it('rejects a payment session for an order that is not payable', async () => {
    const w = makeWorld();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(cashfreeResponse({ payment_session_id: 'sess_1' }));
    w.order.status = 'cancelled';
    await expect(w.payments.createPaymentSession(w.order.id, 'user-1')).rejects.toThrow(/no longer/i);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('never charges the COD handling fee on a prepaid payment', async () => {
    const w = makeWorld();
    // The shopper first chose COD (fee priced into the order), backed out,
    // and is now paying online for the same pending order.
    (w.order as { codFee?: string }).codFee = '10.00';
    w.order.totalAmount = '1509.00';
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(cashfreeResponse({ payment_session_id: 'sess_1', order_id: 'cf_KJ1001' }));

    await w.payments.createPaymentSession(w.order.id, 'user-1');

    const body = JSON.parse(String((fetchMock.mock.calls[0]![1] as RequestInit).body));
    expect(body.order_amount).toBe(1499);
    expect(w.order.totalAmount).toBe('1499.00');
    expect((w.order as { codFee?: string }).codFee).toBe('0.00');
    expect(w.order.paymentMethod).toBe('online');
    // The webhook amount guard compares against this row, so it must agree.
    expect(w.txns.at(-1)?.amount).toBe('1499.00');
  });

  it('refuses a session for an order bound to COD meanwhile, and keeps its COD fee', async () => {
    const w = makeWorld();
    // createPaymentSession read the order as online; a racing confirm-cod
    // has since bound it to COD with the fee (the conditional update sees this).
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    const realApply = w.ordersRepo.applyPaymentMethodCharges.getMockImplementation()!;
    w.ordersRepo.applyPaymentMethodCharges.mockImplementationOnce(async (...args: Parameters<typeof realApply>) => {
      w.order.paymentMethod = 'cod';
      (w.order as { codFee?: string }).codFee = '10.00';
      w.order.totalAmount = '1509.00';
      return realApply(...args);
    });

    await expect(w.payments.createPaymentSession(w.order.id, 'user-1')).rejects.toThrow(/COD orders do not require online payment/);
    expect(w.order.totalAmount).toBe('1509.00');
    expect((w.order as { codFee?: string }).codFee).toBe('10.00');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
