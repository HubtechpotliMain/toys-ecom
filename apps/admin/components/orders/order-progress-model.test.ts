import { describe, expect, it } from 'vitest';
import { buildOrderProgress, type ProgressEvent } from './order-progress-model';

const placed = '2026-10-18T10:00:00.000Z';
const ev = (toStatus: string, createdAt: string): ProgressEvent => ({ toStatus, createdAt });
const states = (steps: ReturnType<typeof buildOrderProgress>) => steps.map((s) => `${s.key}:${s.state}`);

describe('order progress tracker', () => {
  it('marks a freshly confirmed order as awaiting packing', () => {
    const steps = buildOrderProgress({ status: 'confirmed', createdAt: placed, history: [ev('confirmed', '2026-10-18T10:01:00.000Z')] });
    expect(states(steps)).toEqual([
      'placed:done', 'confirmed:done', 'packed:current', 'shipped:upcoming', 'out_for_delivery:upcoming', 'delivered:upcoming',
    ]);
    expect(steps[2]!.hint).toBe('Awaiting packing');
    expect(steps[1]!.at).toBe('2026-10-18T10:01:00.000Z');
    expect(steps[0]!.at).toBe(placed);
  });

  it('shows packing in progress while processing', () => {
    const steps = buildOrderProgress({ status: 'processing', createdAt: placed, history: [ev('confirmed', '2026-10-18T10:01:00.000Z')] });
    expect(steps.find((s) => s.key === 'packed')).toMatchObject({ state: 'current', hint: 'Packing in progress' });
  });

  it('treats ready-to-ship as packed and waiting for pickup', () => {
    const steps = buildOrderProgress({
      status: 'ready_to_ship', createdAt: placed,
      history: [ev('confirmed', '2026-10-18T10:01:00.000Z'), ev('packed', '2026-10-18T12:00:00.000Z'), ev('ready_to_ship', '2026-10-18T13:00:00.000Z')],
    });
    expect(states(steps).slice(0, 4)).toEqual(['placed:done', 'confirmed:done', 'packed:done', 'shipped:current']);
    // The packed stage keeps the time packing was first reached, not the later ready_to_ship event.
    expect(steps.find((s) => s.key === 'packed')!.at).toBe('2026-10-18T12:00:00.000Z');
    expect(steps.find((s) => s.key === 'shipped')!.hint).toBe('Awaiting courier pickup');
  });

  it('completes every stage for a delivered order, with no current step', () => {
    const steps = buildOrderProgress({ status: 'delivered', createdAt: placed, history: [ev('delivered', '2026-10-20T09:00:00.000Z')] });
    expect(steps.every((s) => s.state === 'done')).toBe(true);
    expect(steps.find((s) => s.key === 'delivered')!.at).toBe('2026-10-20T09:00:00.000Z');
  });

  it('uses the earliest time a stage was reached when history is unordered or repeated', () => {
    const steps = buildOrderProgress({
      status: 'shipped', createdAt: placed,
      history: [ev('shipped', '2026-10-19T09:00:00.000Z'), ev('confirmed', '2026-10-18T10:01:00.000Z'), ev('shipped', '2026-10-19T15:00:00.000Z')],
    });
    expect(steps.find((s) => s.key === 'shipped')!.at).toBe('2026-10-19T09:00:00.000Z');
  });

  it('ends a cancelled order in a red Cancelled node after the stages it actually reached', () => {
    const steps = buildOrderProgress({
      status: 'cancelled', createdAt: placed,
      history: [ev('confirmed', '2026-10-18T10:01:00.000Z'), ev('cancelled', '2026-10-18T11:00:00.000Z')],
    });
    expect(states(steps)).toEqual(['placed:done', 'confirmed:done', 'cancelled:failed']);
    expect(steps.at(-1)!.at).toBe('2026-10-18T11:00:00.000Z');
  });

  it('shows a payment-failed order as stopped at the start', () => {
    const steps = buildOrderProgress({ status: 'failed', createdAt: placed, history: [ev('failed', '2026-10-18T10:05:00.000Z')] });
    expect(states(steps)).toEqual(['placed:done', 'payment_failed:failed']);
  });

  it('shows an RTO as a warning node after the journey reached shipping', () => {
    const steps = buildOrderProgress({
      status: 'partially_returned', createdAt: placed,
      history: [ev('confirmed', '2026-10-18T10:01:00.000Z'), ev('shipped', '2026-10-19T09:00:00.000Z'), ev('partially_returned', '2026-10-25T09:00:00.000Z')],
    });
    expect(states(steps).at(-1)).toBe('returned:warning');
    expect(steps.some((s) => s.key === 'delivered')).toBe(false);
  });

  it('flags an undeliverable shipment while the order is still in transit', () => {
    const steps = buildOrderProgress({
      status: 'shipped', createdAt: placed, history: [ev('shipped', '2026-10-19T09:00:00.000Z')], shipmentStatus: 'ndr',
    });
    expect(steps.at(-1)).toMatchObject({ key: 'courier_exception', state: 'warning', label: 'Delivery attempt failed' });
  });

  it('does not flag a courier exception on an order already delivered', () => {
    const steps = buildOrderProgress({ status: 'delivered', createdAt: placed, history: [], shipmentStatus: 'rto_initiated' });
    expect(steps.some((s) => s.key === 'courier_exception')).toBe(false);
  });
});
