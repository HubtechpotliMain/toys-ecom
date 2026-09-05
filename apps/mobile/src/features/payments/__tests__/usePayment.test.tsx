import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { createElement } from 'react';
import { CFPaymentGatewayService } from 'react-native-cashfree-pg-sdk';
import { usePayment } from '../usePayment';
import { useCheckoutStore } from '@/features/checkout/store';
import { api } from '@/core/api/client';

/**
 * Integration test of the payment runner against a scripted API and a
 * scripted Cashfree SDK. Everything the reducer promises is exercised here
 * through the real hook: order creation, session, SDK callbacks, verify.
 */
type Handler = (url: string, init: RequestInit) => Response | Error;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}
const ok = (data: unknown) => json({ success: true, data, error: null });
const fail = (status: number, message: string) => json({ success: false, data: null, error: { code: 'ERR', message } }, status);

const calls: { url: string; method: string; body: unknown }[] = [];
let handler: Handler = () => ok({});
const sdk = CFPaymentGatewayService as unknown as { setCallback: jest.Mock; doPayment: jest.Mock; removeCallback: jest.Mock };
let callback: { onVerify: (id: string) => void; onError: (e: { getMessage: () => string; getCode: () => string }, id: string) => void } | null = null;

const order = { id: 'o1', orderNumber: 'KJ-1', totalAmount: '1499.00', items: [{ id: 'i1' }, { id: 'i2' }] };
const session = { paymentSessionId: 'sess', cashfreeOrderId: 'cf1', orderId: 'o1', transactionId: 't1', paymentEnv: 'sandbox' };
const verifyPending = { status: 'pending', orderId: 'o1', orderNumber: 'KJ-1', paymentStatus: 'pending' };
const verifyCaptured = { status: 'captured', orderId: 'o1', orderNumber: 'KJ-1', paymentStatus: 'captured' };

function script(routes: Record<string, (body: unknown, n: number) => Response | Error>) {
  const counts: Record<string, number> = {};
  handler = (url, init) => {
    const path = new URL(url).pathname.replace(/^\/v1/, '');
    const key = `${init.method ?? 'GET'} ${path}`;
    counts[key] = (counts[key] ?? 0) + 1;
    const route = routes[key];
    if (!route) return fail(404, `unscripted ${key}`);
    return route(init.body ? JSON.parse(String(init.body)) : undefined, counts[key]!);
  };
}

const buildOrder = () => ({ idempotencyKey: useCheckoutStore.getState().idempotencyKey, shippingAddress: { fullName: 'A', phone: '9', line1: 'x', city: 'c', state: 's', postalCode: '110001', country: 'IN' }, paymentMethod: 'online' as const });

function wrapper({ children }: { children: ReactNode }) {
  return createElement(QueryClientProvider, { client: new QueryClient() }, children);
}

beforeEach(async () => {
  calls.length = 0;
  callback = null;
  sdk.setCallback.mockImplementation((cb: typeof callback) => {
    callback = cb;
  });
  sdk.doPayment.mockReset();
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined });
    const res = handler(String(url), init);
    if (res instanceof Error) throw res;
    return res;
  }) as unknown as typeof fetch;
  await api.setSession({ accessToken: 'a', refreshToken: 'r', expiresIn: 900, user: { id: 'u1', email: 'u@x.com', firstName: 'U', lastName: null, role: 'customer' } as never });
  useCheckoutStore.getState().reset();
});

afterEach(async () => {
  await api.clearSession();
});

describe('usePayment — online flow', () => {
  it('creates the order once, opens the SDK, and reaches success only through backend verify', async () => {
    script({
      'POST /checkout/orders': () => ok(order),
      'POST /payments/session/o1': () => ok(session),
      'GET /payments/verify/o1': () => ok(verifyCaptured),
    });
    const { result } = await renderHook(() => usePayment(), { wrapper });

    let run!: Promise<void>;
    await act(async () => {
      run = result.current.start({ buildOrder, method: 'online', amount: 1499 });
    });
    await waitFor(() => expect(sdk.doPayment).toHaveBeenCalledTimes(1));
    expect(result.current.state.phase).toBe('sdkOpen');
    expect(result.current.busy).toBe(true);
    expect(useCheckoutStore.getState().orderId).toBe('o1');
    expect(useCheckoutStore.getState().orderTotal).toBe('1499.00');

    // The SDK saying "verify" is not success…
    await act(async () => callback!.onVerify('cf1'));
    await act(async () => {
      await run;
    });
    // …the backend's "captured" is.
    expect(result.current.state.phase).toBe('success');
    expect(result.current.state.orderNumber).toBe('KJ-1');
    expect(calls.filter((c) => c.url.includes('/checkout/orders')).length).toBe(1);
    expect(useCheckoutStore.getState().orderId).toBeNull(); // draft reset after success
  });

  it('ignores a second tap while busy and never creates a second order', async () => {
    script({
      'POST /checkout/orders': () => ok(order),
      'POST /payments/session/o1': () => ok(session),
      'GET /payments/verify/o1': () => ok(verifyCaptured),
    });
    const { result } = await renderHook(() => usePayment(), { wrapper });
    let first!: Promise<void>;
    await act(async () => {
      first = result.current.start({ buildOrder, method: 'online' });
      void result.current.start({ buildOrder, method: 'online' });
      void result.current.start({ buildOrder, method: 'online' });
    });
    await waitFor(() => expect(sdk.doPayment).toHaveBeenCalledTimes(1));
    await act(async () => callback!.onVerify('cf1'));
    await act(async () => {
      await first;
    });
    expect(calls.filter((c) => c.url.includes('/checkout/orders')).length).toBe(1);
    expect(calls.filter((c) => c.url.includes('/payments/session')).length).toBe(1);
  });

  it('a closed sheet with a still-pending order is "not completed", and retrying reuses the same order', async () => {
    script({
      'POST /checkout/orders': () => ok(order),
      'POST /payments/session/o1': () => ok(session),
      'GET /payments/verify/o1': () => ok(verifyPending),
    });
    const { result } = await renderHook(() => usePayment(), { wrapper });
    let run!: Promise<void>;
    await act(async () => {
      run = result.current.start({ buildOrder, method: 'online' });
    });
    await waitFor(() => expect(sdk.doPayment).toHaveBeenCalledTimes(1));
    await act(async () => callback!.onError({ getMessage: () => 'User has closed the popup', getCode: () => 'USER_CANCELLED' }, 'cf1'));
    await act(async () => {
      await run;
    });
    expect(result.current.state.phase).toBe('closedByUser');
    expect(calls.filter((c) => c.url.includes('/payments/verify')).length).toBe(1);
    expect(useCheckoutStore.getState().orderId).toBe('o1'); // order kept for "Pay now"

    await act(async () => result.current.retry());
    expect(result.current.state.phase).toBe('idle');
    let again!: Promise<void>;
    await act(async () => {
      again = result.current.start({ buildOrder, method: 'online' });
    });
    await waitFor(() => expect(sdk.doPayment).toHaveBeenCalledTimes(2));
    await act(async () => callback!.onVerify('cf1'));
    script({ 'GET /payments/verify/o1': () => ok(verifyCaptured) });
    await act(async () => {
      await again;
    });
    expect(result.current.state.phase).toBe('success');
    expect(calls.filter((c) => c.url.includes('/checkout/orders')).length).toBe(1);
    expect(calls.filter((c) => c.url.includes('/payments/session')).length).toBe(2);
  });

  it('surfaces an order-creation failure with the API message and stays retryable only for transient causes', async () => {
    script({ 'POST /checkout/orders': () => fail(400, 'Insufficient stock for Blocks') });
    const { result } = await renderHook(() => usePayment(), { wrapper });
    await act(async () => {
      await result.current.start({ buildOrder, method: 'online' });
    });
    expect(result.current.state.phase).toBe('error');
    expect(result.current.state.errorMessage).toMatch(/Insufficient stock/);
    expect(result.current.state.retryable).toBe(false);
    expect(sdk.doPayment).not.toHaveBeenCalled();
    expect(useCheckoutStore.getState().orderId).toBeNull();
  });

  it('maps "Order already paid" from the session endpoint to the alreadyPaid screen', async () => {
    useCheckoutStore.getState().markOrderCreated('o1', 'KJ-1');
    script({ 'POST /payments/session/o1': () => fail(400, 'Order already paid') });
    const { result } = await renderHook(() => usePayment(), { wrapper });
    await act(async () => {
      await result.current.start({ method: 'online' });
    });
    expect(result.current.state.phase).toBe('alreadyPaid');
    expect(calls.some((c) => c.url.includes('/checkout/orders'))).toBe(false);
  });
});

describe('usePayment — COD and re-entry', () => {
  it('COD confirms the order server-side and never touches the gateway', async () => {
    script({
      'POST /checkout/orders': () => ok(order),
      'POST /checkout/orders/o1/confirm-cod': () => ok({ ...order, status: 'confirmed' }),
    });
    const { result } = await renderHook(() => usePayment(), { wrapper });
    await act(async () => {
      await result.current.start({ buildOrder, method: 'cod' });
    });
    expect(result.current.state.phase).toBe('success');
    expect(sdk.doPayment).not.toHaveBeenCalled();
    expect(calls.some((c) => c.url.includes('/payments/'))).toBe(false);
  });

  it('checkExistingOrder verifies once: paid meanwhile becomes success, unpaid leaves the machine idle', async () => {
    script({ 'GET /payments/verify/o1': () => ok(verifyPending) });
    const { result } = await renderHook(() => usePayment(), { wrapper });
    await act(async () => {
      await result.current.checkExistingOrder('o1', 'KJ-1');
    });
    expect(result.current.state.phase).toBe('idle');
    expect(calls.filter((c) => c.url.includes('/payments/verify')).length).toBe(1);

    script({ 'GET /payments/verify/o1': () => ok(verifyCaptured) });
    const second = await renderHook(() => usePayment(), { wrapper });
    await act(async () => {
      await second.result.current.checkExistingOrder('o1', 'KJ-1');
    });
    expect(second.result.current.state.phase).toBe('success');
  });

  it('a 404 from verify (no attempt yet) during resume means "not completed", never "confirming"', async () => {
    script({ 'GET /payments/verify/o1': () => fail(404, 'Transaction not found') });
    const { result } = await renderHook(() => usePayment(), { wrapper });
    await act(async () => {
      await result.current.resume('o1', 'KJ-1');
    });
    expect(result.current.state.phase).toBe('closedByUser');
  });
});
