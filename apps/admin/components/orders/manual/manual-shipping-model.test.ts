import { describe, expect, it } from 'vitest';
import { buildStepper, fromLocalInput, lastPartner, quickTimes, rememberPartner, rupees, toLocalInput } from './manual-shipping-model';
import type { ManualShipmentEvent } from '@/lib/api/manual-shipping';

const ev = (status: ManualShipmentEvent['status'], at: string, extra: Partial<ManualShipmentEvent> = {}): ManualShipmentEvent => ({
  id: `${status}-${at}`, status, label: String(status), occurredAt: at, recordedAt: at, location: null, customerMessage: null,
  internalNote: null, ndrReason: null, notified: false, recordedBy: null, voided: false, correction: null, ...extra,
});

describe('buildStepper', () => {
  it('marks done, current and upcoming with timestamps', () => {
    const v = buildStepper({ status: 'IN_TRANSIT', events: [ev('BOOKED', '2026-11-25T05:00:00Z'), ev('PICKED_UP', '2026-11-25T09:00:00Z'), ev('IN_TRANSIT', '2026-11-26T09:00:00Z')] });
    expect(v.steps.map((s) => s.state)).toEqual(['done', 'done', 'current', 'upcoming', 'upcoming']);
    expect(v.steps[1]!.at).toBe('2026-11-25T09:00:00Z');
    expect(v.exception).toBeNull();
  });
  it('shows a failed delivery as a red branch', () => {
    const v = buildStepper({ status: 'NDR', events: [ev('BOOKED', 'a'), ev('PICKED_UP', 'b'), ev('OUT_FOR_DELIVERY', 'c'), ev('NDR', 'd')] });
    expect(v.exception).toEqual({ tone: 'danger', label: 'Delivery failed', at: 'd' });
    expect(v.steps[3]!.state).toBe('upcoming');
  });
  it('shows a return as an amber branch and completes delivered', () => {
    expect(buildStepper({ status: 'RTO_IN_TRANSIT', events: [ev('BOOKED', 'a'), ev('PICKED_UP', 'b'), ev('RTO_INITIATED', 'c'), ev('RTO_IN_TRANSIT', 'd')] }).exception).toMatchObject({ tone: 'warning', label: 'Returning' });
    expect(buildStepper({ status: 'DELIVERED', events: [] }).steps.every((s) => s.state === 'done')).toBe(true);
  });
  it('ignores voided events and corrections', () => {
    const v = buildStepper({ status: 'BOOKED', events: [ev('BOOKED', 'a'), ev('PICKED_UP', 'b', { voided: true }), ev(null, 'c', { correction: { correctsEventId: 'x', reason: null } })] });
    expect(v.steps[1]!.at).toBeNull();
  });
});

describe('times and helpers', () => {
  it('offers Now, Today 10 AM and Yesterday in IST, never in the future', () => {
    const chips = quickTimes(new Date('2026-11-27T06:00:00Z')); // 11:30 IST
    expect(chips.map((c) => c.label)).toEqual(['Now', 'Today 10 AM', 'Yesterday']);
    expect(chips[1]!.iso).toBe('2026-11-27T04:30:00.000Z');
    expect(chips[2]!.iso).toBe('2026-11-26T12:30:00.000Z');
    expect(quickTimes(new Date('2026-11-27T02:00:00Z')).map((c) => c.label)).toEqual(['Now', 'Yesterday']); // 07:30 IST
  });
  it('round-trips datetime-local values', () => {
    const iso = '2026-11-27T06:15:00.000Z';
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
    expect(toLocalInput('nope')).toBe('');
    expect(fromLocalInput('')).toBeNull();
  });
  it('remembers the last partner and survives a broken storage', () => {
    const store = new Map<string, string>();
    const s = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    rememberPartner(s, 'dtdc');
    expect(lastPartner(s)).toBe('dtdc');
    expect(lastPartner({ getItem: () => { throw new Error('denied'); } })).toBeNull();
    expect(() => rememberPartner({ setItem: () => { throw new Error('denied'); } }, 'x')).not.toThrow();
  });
  it('formats rupees', () => {
    expect(rupees(1299)).toBe('₹1,299');
  });
});
