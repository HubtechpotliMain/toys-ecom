import { describe, expect, it } from 'vitest';
import { presentPayment } from './payment-badge';

/**
 * These assert PRESENTATION only — `presentPayment` reads the stored
 * `paymentMethod` / `paymentStatus` and decides what the operator sees. No
 * status is renamed, derived or written anywhere; the stored values are
 * untouched.
 *
 * The case that motivates the whole component is the first `describe` below:
 * the same stored pair (`pending`) must not render the same way for COD and
 * prepaid, because it calls for opposite actions.
 */
describe('COD vs prepaid disambiguation', () => {
  it('reads an unpaid COD order as money to collect, not as a problem', () => {
    const cod = presentPayment('cod', 'pending', '449');
    expect(cod.label).toBe('COD');
    expect(cod.detail).toContain('Collect');
    expect(cod.detail).toContain('449');
  });

  it('reads an unpaid prepaid order as awaiting payment', () => {
    const prepaid = presentPayment('online', 'pending', '1121');
    expect(prepaid.label).toBe('PREPAID');
    expect(prepaid.detail).toBe('Awaiting payment');
  });

  // The regression this component exists to prevent: both rows previously
  // rendered the single word "Pending".
  it('never renders the same text for the two "pending" cases', () => {
    const cod = presentPayment('cod', 'pending', '449');
    const prepaid = presentPayment('online', 'pending', '449');
    expect(cod.detail).not.toBe(prepaid.detail);
    expect(cod.label).not.toBe(prepaid.label);
  });
});

describe('presentPayment', () => {
  it('treats "captured" as money received — the schema\'s paid state', () => {
    const p = presentPayment('online', 'captured', '1121');
    expect(p.label).toBe('PREPAID');
    expect(p.detail).toContain('Paid');
    expect(p.tone).toBe('success');
  });

  it('does not read an authorized-but-uncaptured payment as paid', () => {
    const p = presentPayment('online', 'authorized', '1121');
    expect(p.detail).not.toContain('Paid');
    expect(p.tone).toBe('warning');
  });

  it('surfaces a failed prepaid payment as a danger state', () => {
    const p = presentPayment('online', 'failed', '1121');
    expect(p.detail).toBe('Payment failed');
    expect(p.tone).toBe('danger');
  });

  it('shows a collected COD order as settled', () => {
    const p = presentPayment('cod', 'captured', '449');
    expect(p.label).toBe('COD');
    expect(p.detail).toContain('Collected');
    expect(p.tone).toBe('success');
  });

  it('keeps the method visible on a refund so the row stays identifiable', () => {
    expect(presentPayment('cod', 'refunded', '449').label).toBe('COD');
    expect(presentPayment('online', 'refunded', '1121').label).toBe('PREPAID');
    expect(presentPayment('online', 'refunded', '1121').detail).toContain('Refunded');
  });

  it('defaults a missing method to prepaid, matching the column default', () => {
    expect(presentPayment(null, 'captured', '100').label).toBe('PREPAID');
  });

  it('is case- and whitespace-tolerant about the stored values', () => {
    expect(presentPayment(' COD ', ' Captured ', '449').label).toBe('COD');
    expect(presentPayment(' COD ', ' Captured ', '449').tone).toBe('success');
  });

  it('always states the mode in words, never by colour alone', () => {
    for (const method of ['cod', 'online']) {
      for (const status of ['pending', 'authorized', 'captured', 'failed', 'refunded']) {
        const p = presentPayment(method, status, '100');
        expect(['COD', 'PREPAID']).toContain(p.label);
        expect(p.srText.length).toBeGreaterThan(0);
      }
    }
  });
});
