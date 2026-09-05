import { initialPaymentState, isPaymentBusy, MAX_VERIFY_ATTEMPTS, paymentPhaseCopy, paymentReducer, type PaymentEvent, type PaymentState } from '../machine';

function run(events: PaymentEvent[], from: PaymentState = initialPaymentState): PaymentState {
  return events.reduce(paymentReducer, from);
}

const pending = { status: 'pending' as const, orderId: 'o1', orderNumber: 'KJ-1', paymentStatus: 'pending' as const };
const captured = { status: 'captured' as const, orderId: 'o1', orderNumber: 'KJ-1', paymentStatus: 'captured' as const };
const failed = { status: 'failed' as const, orderId: 'o1', orderNumber: 'KJ-1', paymentStatus: 'failed' as const };

const happyPathToSdk: PaymentEvent[] = [{ type: 'START' }, { type: 'ORDER_CREATED', orderId: 'o1', orderNumber: 'KJ-1' }, { type: 'SESSION_CREATED' }];

describe('payment state machine', () => {
  it('reaches success only through a backend "captured" verify result, never from the SDK callback', () => {
    const afterSdk = run([...happyPathToSdk, { type: 'SDK_VERIFY' }]);
    expect(afterSdk.phase).toBe('verifying');
    const done = paymentReducer(afterSdk, { type: 'VERIFY_RESULT', result: captured });
    expect(done.phase).toBe('success');
    expect(done.orderNumber).toBe('KJ-1');
  });

  it('keeps polling on pending and gives up as pendingUnresolved after the attempt budget', () => {
    let s = run([...happyPathToSdk, { type: 'SDK_VERIFY' }]);
    for (let i = 0; i < MAX_VERIFY_ATTEMPTS - 1; i++) {
      s = paymentReducer(s, { type: 'VERIFY_RESULT', result: pending });
      expect(s.phase).toBe('verifying');
    }
    s = paymentReducer(s, { type: 'VERIFY_RESULT', result: pending });
    expect(s.phase).toBe('pendingUnresolved');
    expect(paymentPhaseCopy(s).body).toMatch(/don't pay again/i);
  });

  it('marks a definitive failure only when the backend says failed', () => {
    const s = run([...happyPathToSdk, { type: 'SDK_VERIFY' }, { type: 'VERIFY_RESULT', result: failed }]);
    expect(s.phase).toBe('failedDefinitive');
    expect(s.retryable).toBe(true);
  });

  it('treats a closed modal as "not completed" (one verify, then closedByUser) — never as failed', () => {
    const closed = run([...happyPathToSdk, { type: 'SDK_ERROR', message: 'User has closed the popup', userClosed: true }]);
    expect(closed.phase).toBe('verifying');
    const s = paymentReducer(closed, { type: 'VERIFY_RESULT', result: pending });
    expect(s.phase).toBe('closedByUser');
    expect(paymentPhaseCopy(s).title).toBe('Payment not completed');
    expect(paymentPhaseCopy(s).body).toMatch(/No money was taken/);
  });

  it('a closed modal whose UPI intent actually completed still becomes success', () => {
    const closed = run([...happyPathToSdk, { type: 'SDK_ERROR', message: 'cancelled', userClosed: true }]);
    expect(paymentReducer(closed, { type: 'VERIFY_RESULT', result: captured }).phase).toBe('success');
  });

  it('an SDK error that is not a close keeps the error copy but still defers to the backend', () => {
    const s = run([...happyPathToSdk, { type: 'SDK_ERROR', message: 'Bank declined', userClosed: false }]);
    expect(s.phase).toBe('verifying');
    expect(s.errorMessage).toBe('Bank declined');
    expect(paymentReducer(s, { type: 'VERIFY_RESULT', result: failed }).errorMessage).toBe('Bank declined');
  });

  it('ignores START while busy (duplicate tap guard)', () => {
    const busy = run([{ type: 'START' }]);
    expect(isPaymentBusy(busy.phase)).toBe(true);
    expect(paymentReducer(busy, { type: 'START' })).toBe(busy);
    const inSdk = run(happyPathToSdk);
    expect(paymentReducer(inSdk, { type: 'START' })).toBe(inSdk);
    expect(inSdk.attempt).toBe(1);
  });

  it('does not create a second order on retry: START after an order exists goes straight to session', () => {
    const closed = run([...happyPathToSdk, { type: 'SDK_ERROR', message: 'closed', userClosed: true }, { type: 'VERIFY_RESULT', result: pending }]);
    const retried = run([{ type: 'RETRY' }, { type: 'START' }], closed);
    expect(retried.phase).toBe('creatingSession');
    expect(retried.orderId).toBe('o1');
    expect(retried.attempt).toBe(2);
  });

  it('recognises an already-paid order from the session endpoint', () => {
    const s = run([{ type: 'START' }, { type: 'ORDER_CREATED', orderId: 'o1', orderNumber: 'KJ-1' }, { type: 'SESSION_FAILED', message: 'Order already paid', retryable: false }]);
    expect(s.phase).toBe('alreadyPaid');
  });

  it('surfaces order creation failures with retryability', () => {
    const s = run([{ type: 'START' }, { type: 'ORDER_FAILED', message: 'Insufficient stock for X', retryable: false }]);
    expect(s.phase).toBe('error');
    expect(s.retryable).toBe(false);
    expect(paymentPhaseCopy(s).body).toMatch(/Insufficient stock/);
  });

  it('network errors during verify count towards the budget, not as failures', () => {
    let s = run([...happyPathToSdk, { type: 'SDK_VERIFY' }]);
    for (let i = 0; i < MAX_VERIFY_ATTEMPTS; i++) s = paymentReducer(s, { type: 'VERIFY_NETWORK_ERROR' });
    expect(s.phase).toBe('pendingUnresolved');
  });

  it('resume after a cold start goes directly to verifying for the saved order', () => {
    const s = paymentReducer(initialPaymentState, { type: 'RESUME', orderId: 'o9', orderNumber: 'KJ-9' });
    expect(s.phase).toBe('verifying');
    expect(s.orderId).toBe('o9');
    expect(paymentReducer(s, { type: 'VERIFY_RESULT', result: { ...captured, orderId: 'o9', orderNumber: 'KJ-9' } }).phase).toBe('success');
  });

  it('ignores events that do not apply to the current phase', () => {
    expect(paymentReducer(initialPaymentState, { type: 'SDK_VERIFY' })).toBe(initialPaymentState);
    expect(paymentReducer(initialPaymentState, { type: 'VERIFY_RESULT', result: captured })).toBe(initialPaymentState);
  });
});
