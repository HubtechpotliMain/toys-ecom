import { describe, expect, it } from 'vitest';
import { mergeTimeline, toneStatus, trackingRefetchInterval, whatsappHref } from './order-tracking';

const label = (s: string) => s.toUpperCase();

describe('mergeTimeline', () => {
  it('merges by time, newest first, and keeps the shipment wording for the same moment', () => {
    const out = mergeTimeline(
      [
        { id: 'h1', toStatus: 'confirmed', notes: null, createdAt: '2026-11-25T05:00:00Z' },
        { id: 'h2', toStatus: 'shipped', notes: 'Courier tracking: PICKED_UP', createdAt: '2026-11-26T09:01:00Z' },
      ],
      [
        { status: 'IN_TRANSIT', label: 'In transit', message: 'On its way', location: 'Delhi hub', occurredAt: '2026-11-27T08:00:00Z' },
        { status: 'PICKED_UP', label: 'Picked up by courier', message: null, location: null, occurredAt: '2026-11-26T09:00:00Z' },
      ],
      label,
    );
    expect(out.map((e) => e.label)).toEqual(['In transit', 'Picked up by courier', 'CONFIRMED']);
    expect(out[0]!.notes).toBe('On its way · Location: Delhi hub');
  });
  it('keeps both when they are not the same moment, and works without shipment events', () => {
    const out = mergeTimeline([{ id: 'h', toStatus: 'shipped', notes: null, createdAt: '2026-11-26T08:00:00Z' }], [
      { status: 'PICKED_UP', label: 'Picked up', message: null, location: null, occurredAt: '2026-11-26T10:00:00Z' },
    ], label);
    expect(out).toHaveLength(2);
    expect(mergeTimeline([{ id: 'h', toStatus: 'pending', notes: null, createdAt: 'x' }], null, label)).toHaveLength(1);
  });
});

describe('helpers', () => {
  it('borrows an order tone for shipment statuses', () => {
    expect(['BOOKED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'NDR', 'DELIVERY_FAILED', 'RTO_INITIATED', 'confirmed'].map(toneStatus)).toEqual([
      'ready_to_ship', 'shipped', 'shipped', 'out_for_delivery', 'delivered', 'failed', 'failed', 'rto', 'confirmed',
    ]);
  });
  it('polls only while the parcel is moving', () => {
    expect(trackingRefetchInterval({ live: true })).toBe(60_000);
    expect(trackingRefetchInterval({ live: false })).toBe(false);
    expect(trackingRefetchInterval(null)).toBe(false);
  });
  it('builds a WhatsApp link only for a real number', () => {
    expect(whatsappHref('+91 99114 75599', 'KJ-1')).toBe('https://wa.me/919911475599?text=Hi%2C%20about%20my%20order%20KJ-1');
    expect(whatsappHref(null, 'KJ-1')).toBeNull();
    expect(whatsappHref('123', 'KJ-1')).toBeNull();
  });
});
