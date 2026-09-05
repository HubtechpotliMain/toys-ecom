import type { PaymentVerifyResponse } from '@repo/types';

/**
 * Payment flow state machine (docs/mobile/01-mobile-architecture.md §9).
 * Pure and synchronous so every transition is unit-testable; the runner in
 * `usePayment` feeds it events from the API and the Cashfree SDK.
 *
 *   idle → creatingOrder → creatingSession → sdkOpen → verifying(n)
 *        → success | failedDefinitive | pendingUnresolved | closedByUser | error
 */
export type PaymentPhase =
  | 'idle'
  | 'creatingOrder'
  | 'creatingSession'
  | 'sdkOpen'
  | 'verifying'
  | 'success'
  | 'failedDefinitive'
  | 'pendingUnresolved'
  | 'closedByUser'
  | 'alreadyPaid'
  | 'error';

export interface PaymentState {
  phase: PaymentPhase;
  orderId: string | null;
  orderNumber: string | null;
  attempt: number;
  verifyAttempt: number;
  errorMessage: string | null;
  /** Retryable (network / gateway) vs terminal (order not payable). */
  retryable: boolean;
  /** The shopper dismissed the SDK; a still-pending verify means "nothing taken", not "failed". */
  closedModal: boolean;
}

export type PaymentEvent =
  | { type: 'START' }
  | { type: 'ORDER_CREATED'; orderId: string; orderNumber: string }
  | { type: 'ORDER_FAILED'; message: string; retryable: boolean }
  | { type: 'SESSION_CREATED' }
  | { type: 'SESSION_FAILED'; message: string; code?: string; retryable: boolean }
  | { type: 'SDK_VERIFY' } // SDK reports completion — NOT proof of payment
  | { type: 'SDK_ERROR'; message: string; userClosed: boolean }
  | { type: 'VERIFY_RESULT'; result: PaymentVerifyResponse }
  | { type: 'VERIFY_NETWORK_ERROR' }
  | { type: 'VERIFY_EXHAUSTED' }
  | { type: 'RETRY' }
  | { type: 'RESUME'; orderId: string; orderNumber: string | null };

export const MAX_VERIFY_ATTEMPTS = 10;
export const VERIFY_INTERVAL_MS = 4_000;

export const initialPaymentState: PaymentState = {
  phase: 'idle',
  orderId: null,
  orderNumber: null,
  attempt: 0,
  verifyAttempt: 0,
  errorMessage: null,
  retryable: false,
  closedModal: false,
};

export function paymentReducer(state: PaymentState, event: PaymentEvent): PaymentState {
  switch (event.type) {
    case 'START':
      if (state.phase !== 'idle' && state.phase !== 'error' && state.phase !== 'closedByUser' && state.phase !== 'failedDefinitive') return state;
      return { ...state, phase: state.orderId ? 'creatingSession' : 'creatingOrder', attempt: state.attempt + 1, errorMessage: null, retryable: false, verifyAttempt: 0, closedModal: false };

    case 'ORDER_CREATED':
      if (state.phase !== 'creatingOrder') return state;
      return { ...state, phase: 'creatingSession', orderId: event.orderId, orderNumber: event.orderNumber };

    case 'ORDER_FAILED':
      if (state.phase !== 'creatingOrder') return state;
      return { ...state, phase: 'error', errorMessage: event.message, retryable: event.retryable };

    case 'SESSION_CREATED':
      if (state.phase !== 'creatingSession') return state;
      return { ...state, phase: 'sdkOpen' };

    case 'SESSION_FAILED':
      if (state.phase !== 'creatingSession') return state;
      if (event.code === 'ALREADY_PAID' || /already paid/i.test(event.message)) return { ...state, phase: 'alreadyPaid', errorMessage: null };
      return { ...state, phase: 'error', errorMessage: event.message, retryable: event.retryable };

    case 'SDK_VERIFY':
      // The SDK's "verify" callback only means the modal finished; the backend decides.
      if (state.phase !== 'sdkOpen') return state;
      return { ...state, phase: 'verifying', verifyAttempt: 0 };

    case 'SDK_ERROR':
      if (state.phase !== 'sdkOpen') return state;
      // A closed modal is not a failure: a UPI intent may still complete, so we
      // verify once and let the backend say whether anything was taken.
      if (event.userClosed) return { ...state, phase: 'verifying', verifyAttempt: MAX_VERIFY_ATTEMPTS - 1, errorMessage: null, closedModal: true };
      return { ...state, phase: 'verifying', verifyAttempt: 0, errorMessage: event.message, closedModal: false };

    case 'VERIFY_RESULT': {
      if (state.phase !== 'verifying') return state;
      const r = event.result;
      if (r.paymentStatus === 'captured' || r.status === 'captured') return { ...state, phase: 'success', orderNumber: r.orderNumber, errorMessage: null };
      if (r.status === 'failed' || r.paymentStatus === 'failed') return { ...state, phase: 'failedDefinitive', errorMessage: state.errorMessage ?? 'Your bank declined the payment.', retryable: true };
      // pending → keep polling until exhausted
      const next = state.verifyAttempt + 1;
      if (next >= MAX_VERIFY_ATTEMPTS) {
        // A single verify after a closed modal that still reads pending ⇒ nothing was taken.
        return state.closedModal ? { ...state, phase: 'closedByUser', verifyAttempt: next } : { ...state, phase: 'pendingUnresolved', verifyAttempt: next };
      }
      return { ...state, verifyAttempt: next };
    }

    case 'VERIFY_NETWORK_ERROR': {
      if (state.phase !== 'verifying') return state;
      const next = state.verifyAttempt + 1;
      return next >= MAX_VERIFY_ATTEMPTS ? { ...state, phase: 'pendingUnresolved', verifyAttempt: next } : { ...state, verifyAttempt: next };
    }

    case 'VERIFY_EXHAUSTED':
      // The backend has no transaction for this order (404): nothing was ever
      // attempted, so after a closed modal / resume it is simply unpaid.
      if (state.phase !== 'verifying') return state;
      return state.closedModal ? { ...state, phase: 'closedByUser' } : { ...state, phase: 'pendingUnresolved' };

    case 'RETRY':
      if (!['error', 'failedDefinitive', 'closedByUser'].includes(state.phase)) return state;
      return { ...state, phase: 'idle', errorMessage: null, retryable: false, verifyAttempt: 0, closedModal: false };

    case 'RESUME':
      // Cold-start / re-entry with a saved order: one verify decides between
      // "paid meanwhile" (success) and "still unpaid" (closedByUser → pay now).
      // Never a 40-second poll — the shopper is waiting to act.
      return { ...initialPaymentState, phase: 'verifying', orderId: event.orderId, orderNumber: event.orderNumber, attempt: 1, verifyAttempt: MAX_VERIFY_ATTEMPTS - 1, closedModal: true };

    default:
      return state;
  }
}

/** True while a tap on "Pay" must be ignored. */
export function isPaymentBusy(phase: PaymentPhase) {
  return phase === 'creatingOrder' || phase === 'creatingSession' || phase === 'sdkOpen' || phase === 'verifying';
}

/** Shopper-facing copy per terminal phase. */
export function paymentPhaseCopy(state: PaymentState): { title: string; body: string } {
  switch (state.phase) {
    case 'success':
      return { title: 'Payment successful', body: `Order ${state.orderNumber ?? ''} is confirmed. We'll notify you when it ships.` };
    case 'failedDefinitive':
      return { title: 'Payment failed', body: state.errorMessage ?? 'The payment did not go through. You have not been charged.' };
    case 'pendingUnresolved':
      return { title: 'Confirming your payment', body: "We're waiting for your bank to confirm. This can take a few minutes — we'll notify you as soon as it's done. Please don't pay again." };
    case 'closedByUser':
      return { title: 'Payment not completed', body: `No money was taken. ${state.orderNumber ? `Order ${state.orderNumber}` : 'Your order'} is saved — you can pay now or change the payment method.` };
    case 'alreadyPaid':
      return { title: 'Already paid', body: 'This order has already been paid for.' };
    case 'error':
      return { title: "Couldn't start payment", body: state.errorMessage ?? 'Please try again.' };
    default:
      return { title: 'Processing', body: 'Please wait…' };
  }
}
