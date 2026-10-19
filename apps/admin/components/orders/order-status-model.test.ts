import { describe, expect, it } from 'vitest';
import {
  ORDER_TABS,
  PILL_CLASS,
  deriveShipmentStage,
  presentNextAction,
  presentOrderStatus,
  presentPaymentState,
  presentShipmentStatus,
  tabIsActive,
} from './order-status-model';
import { readFilters, toApiParams } from './use-order-filters';
import { estimateChargeable, kgToGrams, validatePackageInput } from './package-weight';

const label = (state: string, method: string) => {
  const p = presentPaymentState(state, method);
  return `${p.method} · ${p.state}`;
};

describe('payment labels come from the API payment state, never the raw columns', () => {
  it('uses the agreed wording', () => {
    expect(label('paid', 'online')).toBe('Prepaid · Paid');
    expect(label('payment_pending', 'online')).toBe('Prepaid · Payment pending');
    expect(label('payment_failed', 'online')).toBe('Prepaid · Payment failed');
    expect(label('verification_required', 'online')).toBe('Prepaid · Verification required');
    expect(label('refund_pending', 'online')).toBe('Prepaid · Refund pending');
    expect(label('refunded', 'online')).toBe('Prepaid · Refunded');
    expect(label('cod_confirmed', 'cod')).toBe('COD · Confirmed');
    expect(label('cod_confirmation_required', 'cod')).toBe('COD · Confirmation required');
    expect(label('cod_collected', 'cod')).toBe('COD · Collected');
    expect(label('cod_collection_unrecorded', 'cod')).toBe('COD · Collection pending');
  });

  it('does not manufacture a paid state for an unknown value', () => {
    expect(label('', 'online')).toBe('Prepaid · Unknown');
    expect(presentPaymentState(undefined, 'cod').style).toBe('gray');
  });

  it('colours each state as specified', () => {
    expect(presentPaymentState('cod_confirmed', 'cod').style).toBe('teal-soft');
    expect(presentPaymentState('paid', 'online').style).toBe('mint-soft');
    expect(presentPaymentState('payment_pending', 'online').style).toBe('amber-soft');
    expect(presentPaymentState('payment_failed', 'online').style).toBe('crimson');
    expect(presentPaymentState('refund_pending', 'online').style).toBe('amber-soft');
  });

  it('does not paint a refund green: the gateway acceptance is not a verified settlement', () => {
    expect(presentPaymentState('refunded', 'online').style).toBe('gray');
    expect(presentPaymentState('refunded', 'online').description).toMatch(/not independently confirmed/);
  });

  it('says COD is expected on delivery, not received', () => {
    expect(presentPaymentState('cod_confirmed', 'cod').description).toMatch(/not yet received/);
  });
});

describe('order status palette (exact colour system)', () => {
  it('maps every lifecycle status to its colour and label', () => {
    expect(presentOrderStatus('confirmed')).toEqual({ label: 'Confirmed', style: 'green' });
    expect(presentOrderStatus('processing')).toEqual({ label: 'Processing', style: 'orange' });
    expect(presentOrderStatus('packed')).toEqual({ label: 'Packed', style: 'magenta' });
    expect(presentOrderStatus('ready_to_ship')).toEqual({ label: 'Ready to ship', style: 'violet' });
    expect(presentOrderStatus('shipped')).toEqual({ label: 'In transit', style: 'blue' });
    expect(presentOrderStatus('out_for_delivery')).toEqual({ label: 'Out for delivery', style: 'cyan' });
    expect(presentOrderStatus('delivered')).toEqual({ label: 'Delivered', style: 'emerald' });
    expect(presentOrderStatus('cancelled')).toEqual({ label: 'Cancelled', style: 'red' });
    expect(presentOrderStatus('on_hold').label).toBe('On hold');
    expect(presentOrderStatus('something_new')).toEqual({ label: 'Something new', style: 'gray' });
  });

  it('keeps Confirmed and Delivered both green but visibly different', () => {
    const confirmed = presentOrderStatus('confirmed');
    const delivered = presentOrderStatus('delivered');
    expect(confirmed.style).not.toBe(delivered.style);
    expect(PILL_CLASS[confirmed.style]).toContain('green');
    expect(PILL_CLASS[delivered.style]).toContain('emerald');
    expect(confirmed.label).not.toBe(delivered.label);
  });

  it('gives every other lifecycle status its own colour', () => {
    const styles = ['confirmed', 'processing', 'packed', 'ready_to_ship', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'].map(
      (s) => presentOrderStatus(s).style,
    );
    expect(new Set(styles).size).toBe(styles.length);
  });
});

// Hex values of the Tailwind shades used for solid pills (white text on each).
const SOLID_HEX: Record<string, string> = {
  'bg-green-700': '#15803d',
  'bg-emerald-800': '#065f46',
  'bg-orange-700': '#c2410c',
  'bg-fuchsia-700': '#a21caf',
  'bg-violet-600': '#7c3aed',
  'bg-blue-600': '#2563eb',
  'bg-cyan-700': '#0e7490',
  'bg-red-600': '#dc2626',
  'bg-red-800': '#991b1b',
  'bg-amber-700': '#b45309',
  'bg-slate-700': '#334155',
  'bg-gray-600': '#4b5563',
};
const SOFT_HEX: Record<string, [string, string]> = {
  'amber-soft': ['#fef3c7', '#78350f'],
  'teal-soft': ['#ccfbf1', '#134e4a'],
  'mint-soft': ['#d1fae5', '#064e3b'],
  'red-soft': ['#fee2e2', '#7f1d1d'],
  'indigo-soft': ['#e0e7ff', '#312e81'],
  'purple-soft': ['#f3e8ff', '#581c87'],
  'blue-soft': ['#dbeafe', '#1e3a8a'],
  'cyan-soft': ['#cffafe', '#164e63'],
  'green-soft': ['#dcfce7', '#14532d'],
};

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe('badge colour contrast (WCAG AA, 4.5:1 for small text)', () => {
  const solids = Object.entries(PILL_CLASS).filter(([, c]) => c.includes('text-white'));
  it.each(solids)('solid pill %s has white text on an AA-passing fill', (_style, classes) => {
    const bg = classes.split(' ').find((c) => c.startsWith('bg-'))!;
    const hex = SOLID_HEX[bg];
    expect(hex, `${bg} missing from the test's colour table`).toBeDefined();
    expect(contrast('#ffffff', hex!)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(SOFT_HEX))('soft pill %s has dark text on a light fill', (_style, [bg, fg]) => {
    expect(contrast(bg, fg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('shipment column', () => {
  it('describes the packing step before a shipment exists', () => {
    expect(deriveShipmentStage('confirmed', null)?.label).toBe('Not packed');
    expect(deriveShipmentStage('processing', null)?.label).toBe('Packing');
    expect(deriveShipmentStage('packed', null)?.label).toBe('Ready to book');
  });

  it('keeps courier assignment, label and pickup as separate facts', () => {
    expect(deriveShipmentStage('ready_to_ship', { status: 'awb_assigned', hasLabel: false })?.label).toBe('Courier assigned');
    expect(deriveShipmentStage('ready_to_ship', { status: 'awb_assigned', hasLabel: true })?.label).toBe('Label created');
    expect(deriveShipmentStage('ready_to_ship', { status: 'pickup_scheduled' })?.label).toBe('Pickup scheduled');
    expect(deriveShipmentStage('shipped', { status: 'picked_up' })?.label).toBe('Picked up');
    expect(deriveShipmentStage('shipped', { status: 'in_transit' })?.label).toBe('In transit');
  });

  it('shows failures and RTO distinctly', () => {
    expect(deriveShipmentStage('confirmed', { status: 'create_failed' })).toEqual({ label: 'Booking failed', style: 'red' });
    expect(presentShipmentStatus('ndr')?.label).toBe('Delivery failed');
    expect(presentShipmentStatus('rto_initiated')?.label).toBe('RTO initiated');
    expect(presentShipmentStatus('rto_in_transit')?.label).toBe('RTO in transit');
    expect(presentShipmentStatus('rto_delivered')?.label).toBe('RTO delivered');
  });

  it('has nothing to show for cancelled or unpaid orders, and no shipment for null', () => {
    expect(deriveShipmentStage('cancelled', { status: 'created' })).toBeNull();
    expect(deriveShipmentStage('pending', null)).toBeNull();
    expect(presentShipmentStatus(null)).toBeNull();
  });
});

describe('next action', () => {
  it('labels actions and knows which need someone now', () => {
    expect(presentNextAction('begin_processing')).toMatchObject({ label: 'Begin processing', actionable: true });
    expect(presentNextAction('complete_packing').label).toBe('Continue packing');
    expect(presentNextAction('verify_payment')).toMatchObject({ label: 'Resolve payment', exception: true });
    expect(presentNextAction('await_customer_payment').actionable).toBe(false);
    expect(presentNextAction('none').label).toBe('View details');
  });

  it('surfaces a failed courier booking and a cancellation', () => {
    expect(presentNextAction('create_shipment', { shipmentStatus: 'create_failed' })).toMatchObject({
      label: 'Resolve shipment issue',
      exception: true,
    });
    expect(presentNextAction('none', { status: 'cancelled' }).label).toBe('View cancellation');
  });
});

describe('tabs', () => {
  it('lists every requested view', () => {
    expect(ORDER_TABS.map((t) => t.label)).toEqual([
      'All orders', 'Needs action', 'Confirmed', 'Processing', 'Ready to ship',
      'In transit', 'Delivered', 'Payment issues', 'Cancelled', 'Returns / RTO',
    ]);
  });

  it('activates exactly one tab per view and stage', () => {
    const active = (view: string, stage = '') => ORDER_TABS.filter((t) => tabIsActive(t, view, stage)).map((t) => t.key);
    expect(active('queue')).toEqual(['needs_action']);
    expect(active('queue', 'to_process')).toEqual(['confirmed']);
    expect(active('queue', 'ready_to_ship')).toEqual(['ready_to_ship']);
    expect(active('all')).toEqual(['all']);
    expect(active('returns_rto')).toEqual(['returns_rto']);
    expect(active('cod_to_collect')).toEqual([]);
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

describe('package input', () => {
  const ok = { weightKg: '0.75', lengthCm: '30', widthCm: '20', heightCm: '10' };

  it('accepts a sensible parcel and converts kg to whole grams', () => {
    expect(validatePackageInput(ok)).toEqual({});
    expect(kgToGrams('0.75')).toBe(750);
    expect(kgToGrams('1.005')).toBe(1005);
  });

  it.each([
    ['empty', { ...ok, weightKg: '' }, 'weightKg'],
    ['zero', { ...ok, lengthCm: '0' }, 'lengthCm'],
    ['negative', { ...ok, widthCm: '-2' }, 'widthCm'],
    ['not a number', { ...ok, heightCm: 'abc' }, 'heightCm'],
    ['Infinity', { ...ok, heightCm: 'Infinity' }, 'heightCm'],
    ['too heavy', { ...ok, weightKg: '50.1' }, 'weightKg'],
    ['too long', { ...ok, lengthCm: '301' }, 'lengthCm'],
  ])('rejects %s', (_name, input, field) => {
    expect(Object.keys(validatePackageInput(input))).toContain(field);
  });

  it('matches the API estimate for the worked example', () => {
    // Same figures as apps/api/test/package-edit.spec.ts: 30x20x10 cm, 750 g.
    expect(estimateChargeable(ok)).toMatchObject({ actualKg: 0.75, volumetricKg: 1.2, chargeableKg: 1.5, basis: 'volumetric' });
  });
});
