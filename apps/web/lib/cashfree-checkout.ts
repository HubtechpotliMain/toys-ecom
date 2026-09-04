import type { PaymentSessionResponse } from '@repo/types';

/**
 * The shopper closed the Cashfree modal before completing the payment.
 *
 * The SDK reports this through the same `{ error }` shape it uses for real
 * failures ("User has closed the popup"), which used to surface verbatim as
 * a red error under the Pay button — the single most common "I saw an error
 * while paying" report. It is not an error: nothing was charged, the order
 * is saved, and pressing Pay again simply issues a fresh payment session.
 */
export class PaymentWindowClosedError extends Error {
  constructor() {
    super('Payment window was closed before the payment completed.');
    this.name = 'PaymentWindowClosedError';
  }
}

export type CashfreeOutcome =
  /** The modal finished (success or decline) — verify with the backend. */
  | 'completed'
  /** The browser is being redirected by the gateway; do nothing else. */
  | 'redirecting';

const CLOSED_RE = /clos|dismiss|cancel/i;

/**
 * Single entry point for opening the Cashfree hosted checkout.
 *
 * Every caller (checkout, failure-page retry, account "Complete payment")
 * used to duplicate the load/mode/result handling and disagreed on how to
 * treat the result. Trusting the backend-reported environment is the fix for
 * the earlier `payment_session_id_invalid` drift; keep that invariant here.
 */
export async function openCashfreeCheckout(session: PaymentSessionResponse): Promise<CashfreeOutcome> {
  const sessionId = session.paymentSessionId;
  if (!sessionId || typeof sessionId !== 'string') {
    throw new Error('Could not start payment. Please try again.');
  }
  const mode =
    session.paymentEnv ??
    (process.env.NEXT_PUBLIC_CASHFREE_ENV === 'production' ? 'production' : 'sandbox');

  const { load } = await import('@cashfreepayments/cashfree-js');
  const cashfree = await load({ mode });
  if (!cashfree) throw new Error('Payment window could not be loaded. Please try again.');

  const result = await cashfree.checkout({ paymentSessionId: sessionId, redirectTarget: '_modal' });
  if (result && 'error' in result && result.error) {
    const message = result.error.message ?? '';
    if (CLOSED_RE.test(message)) throw new PaymentWindowClosedError();
    throw new Error(message || 'We could not open the payment window. Please try again.');
  }
  if (result && 'redirect' in result && result.redirect) return 'redirecting';
  return 'completed';
}
