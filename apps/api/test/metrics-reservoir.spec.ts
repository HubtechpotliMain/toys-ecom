import { describe, expect, it } from 'vitest';
import {
  LatencyReservoir,
  mergeSnapshots,
  RESERVOIR_SIZE,
  type ReservoirSnapshot,
} from '../src/modules/performance/engines/latency-reservoir';

/**
 * The metrics hot path used to keep every sample in a JSON array in Redis and
 * rewrite the whole array on each request: four round-trips plus two JSON
 * parses and two stringifies of a multi-kilobyte payload, per HTTP request.
 * Because a read-modify-write is not atomic, concurrent requests overwrote each
 * other, so the reported percentiles were wrong under exactly the load they
 * described.
 *
 * These tests pin the two properties that replacement depends on: counts and
 * sums stay exact at any volume, and memory stays bounded.
 */

describe('LatencyReservoir', () => {
  it('keeps count and sum exact regardless of sample count', () => {
    const r = new LatencyReservoir();
    let expectedSum = 0;
    for (let i = 1; i <= 10_000; i++) {
      r.record(i);
      expectedSum += i;
    }
    const snap = r.drain()!;
    expect(snap.count).toBe(10_000);
    expect(snap.sum).toBe(expectedSum);
    expect(snap.min).toBe(1);
    expect(snap.max).toBe(10_000);
  });

  it('bounds memory no matter how much traffic arrives', () => {
    const r = new LatencyReservoir();
    for (let i = 0; i < 100_000; i++) r.record(i);
    const snap = r.drain()!;
    expect(snap.samples.length).toBe(RESERVOIR_SIZE);
    expect(snap.count).toBe(100_000);
  });

  it('drains exactly once, so a flush cannot double-count', () => {
    const r = new LatencyReservoir();
    r.record(10);
    r.record(20);
    expect(r.drain()?.count).toBe(2);
    expect(r.drain()).toBeNull();
    expect(r.isEmpty).toBe(true);
  });

  it('ignores nonsense observations', () => {
    const r = new LatencyReservoir();
    r.record(Number.NaN);
    r.record(Number.POSITIVE_INFINITY);
    r.record(-5);
    expect(r.drain()).toBeNull();
  });

  it('produces a representative sample, not just the first N values', () => {
    const r = new LatencyReservoir();
    // First half small, second half large. A naive "keep the first N" would
    // never see a value above 1000 and would report a p95 that is pure fiction.
    for (let i = 0; i < 5000; i++) r.record(1);
    for (let i = 0; i < 5000; i++) r.record(1000);
    const snap = r.drain()!;
    const large = snap.samples.filter((v) => v === 1000).length;
    expect(large).toBeGreaterThan(RESERVOIR_SIZE * 0.2);
    expect(large).toBeLessThan(RESERVOIR_SIZE * 0.8);
  });

  it('single-value series reports that value as min, max and average', () => {
    const r = new LatencyReservoir();
    r.record(42);
    const snap = r.drain()!;
    expect(snap.min).toBe(42);
    expect(snap.max).toBe(42);
    expect(snap.sum / snap.count).toBe(42);
  });
});

describe('mergeSnapshots', () => {
  const snap = (count: number, sum: number, samples: number[]): ReservoirSnapshot => ({
    count,
    sum,
    min: Math.min(...samples),
    max: Math.max(...samples),
    samples,
  });

  it('adds counts and sums across instances without losing any', () => {
    // This is the property the old shared-key design could not hold: two
    // instances writing concurrently silently discarded one another's data.
    const merged = mergeSnapshots([
      snap(100, 1000, [5, 15]),
      snap(250, 5000, [20, 40]),
      snap(50, 250, [1, 9]),
    ]);
    expect(merged.count).toBe(400);
    expect(merged.sum).toBe(6250);
    expect(merged.min).toBe(1);
    expect(merged.max).toBe(40);
  });

  it('ignores empty and missing series', () => {
    const merged = mergeSnapshots([snap(10, 100, [10]), { count: 0, sum: 0, min: 0, max: 0, samples: [] }]);
    expect(merged.count).toBe(10);
  });

  it('returns a zeroed result for no input rather than Infinity', () => {
    const merged = mergeSnapshots([]);
    expect(merged).toEqual({ count: 0, sum: 0, min: 0, max: 0, samples: [] });
  });

  it('keeps the merged sample bounded across a large fleet', () => {
    const many = Array.from({ length: 60 }, () =>
      snap(1000, 10_000, Array.from({ length: RESERVOIR_SIZE }, (_, i) => i)),
    );
    const merged = mergeSnapshots(many);
    expect(merged.count).toBe(60_000);
    expect(merged.samples.length).toBeLessThanOrEqual(RESERVOIR_SIZE * 4 + 1);
  });
});
