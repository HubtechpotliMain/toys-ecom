import { describe, expect, it } from 'vitest';
import {
  presentNextAction,
  presentOrderStatus,
  presentPaymentState,
  presentShipmentStatus,
} from './order-status-model';
import { readFilters, toApiParams } from './use-order-filters';

const label = (state: string, method: string) => {
  const p = presentPaymentState(state, method);
  return `${p.method} · ${p.state}`;
};

describe('payment labels come from the API payment state, never the raw columns', () => {
  it('uses the agreed wording', () => {
    expect(label('paid', 'online')).toBe('PREPAID · PAID');
    expect(label('payment_pending', 'online')).toBe('PREPAID · PAYMENT PENDING');
    expect(label('payment_failed', 'online')).toBe('PREPAID · PAYMENT FAILED');
    expect(label('verification_required', 'online')).toBe('PREPAID · VERIFICATION REQUIRED');
    expect(label('cod_confirmed', 'cod')).toBe('COD · CONFIRMED');
    expect(label('cod_confirmation_required', 'cod')).toBe('COD · CONFIRMATION REQUIRED');
    expect(label('cod_collected', 'cod')).toBe('COD · COLLECTED');
    expect(label('cod_collection_unrecorded', 'cod')).toBe('COD · COLLECTION NOT RECORDED');
  });

  it('does not manufacture a paid state for an unknown value', () => {
    expect(label('', 'online')).toBe('PREPAID · UNKNOWN');
    expect(presentPaymentState(undefined, 'cod').tone).toBe('gray');
  });

  it('marks unsettled states amber/red, settled states green/blue', () => {
    expect(presentPaymentState('paid', 'online').tone).toBe('green');
    expect(presentPaymentState('payment_pending', 'online').tone).toBe('amber');
    expect(presentPaymentState('payment_failed', 'online').tone).toBe('red');
    expect(presentPaymentState('cod_confirmed', 'cod').tone).toBe('blue');
    expect(presentPaymentState('cod_confirmation_required', 'cod').tone).toBe('amber');
  });
});

describe('order status palette', () => {
  it('follows the semantic mapping', () => {
    expect(presentOrderStatus('confirmed')).toEqual({ label: 'Confirmed', tone: 'blue' });
    expect(presentOrderStatus('ready_to_ship')).toEqual({ label: 'Ready to ship', tone: 'indigo' });
    expect(presentOrderStatus('processing').tone).toBe('purple');
    expect(presentOrderStatus('shipped').tone).toBe('teal');
    expect(presentOrderStatus('delivered').tone).toBe('green');
    expect(presentOrderStatus('failed')).toEqual({ label: 'Payment failed', tone: 'red' });
    expect(presentOrderStatus('cancelled').tone).toBe('muted-red');
    expect(presentOrderStatus('refunded').tone).toBe('gray');
    expect(presentOrderStatus('something_new')).toEqual({ label: 'Something new', tone: 'gray' });
  });

  it('keeps shipment status separate from order status', () => {
    expect(presentShipmentStatus(null)).toBeNull();
    expect(presentShipmentStatus('awb_assigned')?.label).toBe('AWB assigned');
    expect(presentShipmentStatus('create_failed')?.tone).toBe('red');
  });

  it('labels next actions and knows which need someone now', () => {
    expect(presentNextAction('create_shipment')).toEqual({ label: 'Create shipment', actionable: true });
    expect(presentNextAction('await_customer_payment').actionable).toBe(false);
  });
});

describe('order filters in the URL', () => {
  it('defaults to the fulfillment queue, newest first', () => {
    const f = readFilters(new URLSearchParams(''));
    expect(f.view).toBe('queue');
    expect(f.sort).toBe('newest');
  });

  it('sends only set filters, and a stage only with the queue', () => {
    const queue = readFilters(new URLSearchParams('stage=ready_to_ship&paymentMethod=cod&page=3'));
    expect(toApiParams(queue, { includePaging: true })).toEqual({
      view: 'queue',
      stage: 'ready_to_ship',
      paymentMethod: 'cod',
      sort: 'newest',
      page: 3,
    });
    const all = readFilters(new URLSearchParams('view=all&stage=ready_to_ship'));
    expect(toApiParams(all)).toEqual({ view: 'all', sort: 'newest' });
  });
});
