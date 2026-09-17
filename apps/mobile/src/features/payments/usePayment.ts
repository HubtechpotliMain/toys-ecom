import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { isApiClientError } from '@/core/api/errors';
import { qk } from '@/core/api/query-keys';
import { analytics } from '@/core/analytics/analytics';
import { logger } from '@/core/observability/logger';
import { checkoutApi, type CreateOrderInput } from '@/features/checkout/api';
import { paymentsApi } from '@/features/orders/api';
import { useCheckoutStore } from '@/features/checkout/store';
import { openCashfreeCheckout } from './cashfree';
import { initialPaymentState, isPaymentBusy, paymentReducer, VERIFY_INTERVAL_MS, type PaymentEvent, type PaymentState } from './machine';

interface StartArgs {
  /** Builds the order payload. Not called when a pending order already exists. */
  buildOrder?: () => CreateOrderInput;
  guestPhone?: string;
  /** COD skips Cashfree entirely. */
  method: 'online' | 'cod';
  amount?: number;
}

/**
 * Drives the payment state machine against the real backend and SDK.
 *
 * Guarantees (docs §9): one order per idempotency key; Pay is a no-op while
 * busy; the SDK callback never marks success; success/failure come only from
 * `/payments/verify` (which itself reads Cashfree + the atomic capture claim);
 * a closed modal verifies once and reports "not completed", never "failed";
 * the app resumes at the saved order after being killed mid-payment.
 */
export function usePayment() {
  const [state, setState] = useState<PaymentState>(initialPaymentState);
  // Synchronous mirror of the machine so async flows can read the phase
  // immediately after dispatching, without waiting for a re-render. Only
  // written inside send() and read in callbacks/effects — never during render.
  const stateRef = useRef<PaymentState>(initialPaymentState);
  const qc = useQueryClient();
  const checkout = useCheckoutStore();
  const cancelled = useRef(false);
  const guestPhoneRef = useRef<string | undefined>(undefined);
  const checkedOrderRef = useRef<string | null>(null);

  useEffect(() => () => void (cancelled.current = true), []);

  const send = useCallback((event: PaymentEvent) => {
    if (cancelled.current) return;
    const next = paymentReducer(stateRef.current, event);
    stateRef.current = next;
    setState(next);
  }, []);

  const invalidate = useCallback(() => {
    void qc.invalidateQueries({ queryKey: qk.cart.all });
    void qc.invalidateQueries({ queryKey: qk.orders.all });
  }, [qc]);

  /** Poll verify until the machine reaches a terminal phase. */
  const verifyLoop = useCallback(
    async (orderId: string) => {
      while (true) {
        if (cancelled.current) return;
        const current = stateRef.current;
        if (current.phase !== 'verifying') return;
        try {
          const result = await paymentsApi.verify(orderId, guestPhoneRef.current);
          send({ type: 'VERIFY_RESULT', result });
        } catch (err) {
          if (isApiClientError(err) && err.status === 404) {
            send({ type: 'VERIFY_EXHAUSTED' });
            return;
          }
          send({ type: 'VERIFY_NETWORK_ERROR' });
        }
        const after = stateRef.current;
        if (after.phase !== 'verifying') return;
        await new Promise((r) => setTimeout(r, VERIFY_INTERVAL_MS));
      }
    },
    [send],
  );

  // Terminal-phase side effects.
  useEffect(() => {
    if (state.phase === 'success') {
      analytics.track('payment_success', { orderId: state.orderId ?? undefined, orderNumber: state.orderNumber ?? undefined });
      analytics.track('purchase', { orderId: state.orderId ?? undefined, orderNumber: state.orderNumber ?? undefined, currency: 'INR' });
      checkout.reset();
      invalidate();
    } else if (state.phase === 'failedDefinitive') {
      analytics.track('payment_failure', { orderId: state.orderId ?? undefined, reason: 'declined' });
      invalidate();
    } else if (state.phase === 'closedByUser') {
      analytics.track('payment_cancelled', { orderId: state.orderId ?? undefined });
    } else if (state.phase === 'pendingUnresolved') {
      invalidate();
    } else if (state.phase === 'alreadyPaid') {
      checkout.reset();
      invalidate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase]);

  // If the OS suspends us during the SDK modal and we come back in `verifying`, keep polling.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      const cur = stateRef.current;
      if (s === 'active' && cur.phase === 'verifying' && cur.orderId) void verifyLoop(cur.orderId);
    });
    return () => sub.remove();
  }, [verifyLoop]);

  const start = useCallback(
    async ({ buildOrder, guestPhone, method, amount }: StartArgs) => {
      if (isPaymentBusy(stateRef.current.phase)) return; // duplicate tap guard
      guestPhoneRef.current = guestPhone;
      send({ type: 'START' });
      let orderId = stateRef.current.orderId ?? checkout.orderId;
      let orderNumber = stateRef.current.orderNumber ?? checkout.orderNumber;

      // 1. Order (idempotent by key). Skipped when a pending order already exists.
      if (!orderId) {
        if (!buildOrder) {
          send({ type: 'ORDER_FAILED', message: 'Please review your delivery details.', retryable: false });
          return;
        }
        analytics.track('begin_checkout', { value: amount, currency: 'INR', method });
        try {
          const order = await checkoutApi.createOrder(buildOrder());
          orderId = order.id;
          orderNumber = order.orderNumber;
          checkout.markOrderCreated(order.id, order.orderNumber, { total: order.totalAmount, itemCount: order.items?.length ?? null });
          send({ type: 'ORDER_CREATED', orderId: order.id, orderNumber: order.orderNumber });
        } catch (err) {
          const retryable = isApiClientError(err) ? err.isOffline || err.isServerError : true;
          const message = isApiClientError(err) ? err.userMessage : 'Could not place the order.';
          logger.warn('checkout.order.failed', { code: isApiClientError(err) ? err.code : undefined });
          send({ type: 'ORDER_FAILED', message, retryable });
          return;
        }
      } else {
        send({ type: 'ORDER_CREATED', orderId, orderNumber: orderNumber ?? '' });
      }

      // COD: no gateway.
      if (method === 'cod') {
        try {
          await checkoutApi.confirmCod(orderId, guestPhone);
          send({ type: 'SESSION_CREATED' });
          send({ type: 'SDK_VERIFY' });
          send({ type: 'VERIFY_RESULT', result: { status: 'captured', orderId, orderNumber: orderNumber ?? '', paymentStatus: 'captured' } });
        } catch (err) {
          const message = isApiClientError(err) ? err.userMessage : 'Could not confirm the order.';
          const retryable = isApiClientError(err) ? err.isOffline || err.isServerError : true;
          send({ type: 'SESSION_FAILED', message, retryable });
        }
        return;
      }

      // 2. Cashfree session (never retried automatically — each call is a new attempt).
      analytics.track('payment_started', { orderId, value: amount, currency: 'INR' });
      let session;
      try {
        session = await paymentsApi.createSession(orderId, guestPhone);
        send({ type: 'SESSION_CREATED' });
      } catch (err) {
        const message = isApiClientError(err) ? err.userMessage : 'Could not start the payment.';
        const code = isApiClientError(err) && /already paid/i.test(err.message) ? 'ALREADY_PAID' : undefined;
        const retryable = isApiClientError(err) ? err.isOffline || err.isServerError || err.status === 503 : true;
        send({ type: 'SESSION_FAILED', message, code, retryable });
        return;
      }

      // 3. Native SDK. Whatever it says, the backend decides.
      const outcome = await openCashfreeCheckout(session);
      if (outcome.kind === 'verify') send({ type: 'SDK_VERIFY' });
      else send({ type: 'SDK_ERROR', message: outcome.message, userClosed: outcome.userClosed });

      // 4. Verify loop.
      await verifyLoop(orderId);
    },
    [checkout, send, verifyLoop],
  );

  /**
   * Re-entry with a saved order (cold start, "Complete payment" from My
   * Orders): a single verify. Paid meanwhile → success screen; otherwise the
   * machine stays idle and the screen offers Pay for the saved order.
   */
  const checkExistingOrder = useCallback(
    async (orderId: string, orderNumber: string | null, guestPhone?: string) => {
      if (checkedOrderRef.current === orderId || isPaymentBusy(stateRef.current.phase)) return;
      checkedOrderRef.current = orderId;
      guestPhoneRef.current = guestPhone;
      try {
        const result = await paymentsApi.verify(orderId, guestPhone);
        if (cancelled.current) return;
        if (result.paymentStatus === 'captured' || result.status === 'captured') {
          send({ type: 'RESUME', orderId, orderNumber });
          send({ type: 'VERIFY_RESULT', result });
        }
      } catch (err) {
        // 404 = no attempt yet; network = decide later. Either way the shopper can pay.
        logger.debug('payment.check.skipped', { code: isApiClientError(err) ? err.code : undefined });
      }
    },
    [send],
  );

  /** Full resume through the machine (one verify, then success or "not completed"). */
  const resume = useCallback(
    async (orderId: string, orderNumber: string | null, guestPhone?: string) => {
      guestPhoneRef.current = guestPhone;
      send({ type: 'RESUME', orderId, orderNumber });
      await verifyLoop(orderId);
    },
    [send, verifyLoop],
  );

  const retry = useCallback(() => send({ type: 'RETRY' }), [send]);

  return { state, start, resume, checkExistingOrder, retry, busy: isPaymentBusy(state.phase) };
}
