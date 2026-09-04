/**
 * Fixed-memory latency accumulator.
 *
 * Replaces the previous approach of keeping every sample in a JSON array in
 * Redis and rewriting the whole array on each request. That cost four Redis
 * round-trips plus two JSON parses and two stringifies of a multi-kilobyte
 * payload *per HTTP request*, and — because a read-modify-write is not atomic —
 * concurrent requests overwrote each other, so the percentiles it produced were
 * wrong under exactly the load they were meant to describe.
 *
 * Here, counters are exact and percentiles come from a bounded reservoir
 * sample, so memory per series is constant regardless of traffic.
 */

/** Samples retained per series for percentile estimation. */
export const RESERVOIR_SIZE = 256;

export interface ReservoirSnapshot {
  count: number;
  sum: number;
  min: number;
  max: number;
  /** Bounded, uniformly-sampled observations. */
  samples: number[];
}

export class LatencyReservoir {
  private count = 0;
  private sum = 0;
  private min = Number.POSITIVE_INFINITY;
  private max = 0;
  private readonly samples: number[] = [];

  record(value: number) {
    if (!Number.isFinite(value) || value < 0) return;
    this.count += 1;
    this.sum += value;
    if (value < this.min) this.min = value;
    if (value > this.max) this.max = value;

    // Algorithm R: every observation has an equal chance of being retained, so
    // the sample stays representative as traffic grows without the array
    // growing with it.
    if (this.samples.length < RESERVOIR_SIZE) {
      this.samples.push(value);
      return;
    }
    const idx = Math.floor(Math.random() * this.count);
    if (idx < RESERVOIR_SIZE) this.samples[idx] = value;
  }

  get isEmpty() {
    return this.count === 0;
  }

  /** Reads and clears, so a flush cannot double-count what it just sent. */
  drain(): ReservoirSnapshot | null {
    if (this.count === 0) return null;
    const snapshot: ReservoirSnapshot = {
      count: this.count,
      sum: this.sum,
      min: this.min === Number.POSITIVE_INFINITY ? 0 : this.min,
      max: this.max,
      samples: this.samples.slice(),
    };
    this.count = 0;
    this.sum = 0;
    this.min = Number.POSITIVE_INFINITY;
    this.max = 0;
    this.samples.length = 0;
    return snapshot;
  }
}

/** Combines per-instance snapshots into one view of the whole fleet. */
export function mergeSnapshots(snapshots: ReservoirSnapshot[]): ReservoirSnapshot {
  const merged: ReservoirSnapshot = {
    count: 0,
    sum: 0,
    min: Number.POSITIVE_INFINITY,
    max: 0,
    samples: [],
  };
  for (const s of snapshots) {
    if (!s || !s.count) continue;
    merged.count += s.count;
    merged.sum += s.sum;
    if (s.min < merged.min) merged.min = s.min;
    if (s.max > merged.max) merged.max = s.max;
    merged.samples.push(...s.samples);
  }
  if (merged.min === Number.POSITIVE_INFINITY) merged.min = 0;
  // Keep the merged sample bounded too, so a fleet of many instances cannot
  // make the aggregate read arbitrarily large.
  if (merged.samples.length > RESERVOIR_SIZE * 4) {
    const step = merged.samples.length / (RESERVOIR_SIZE * 4);
    const trimmed: number[] = [];
    for (let i = 0; i < merged.samples.length; i += step) {
      trimmed.push(merged.samples[Math.floor(i)]!);
    }
    merged.samples = trimmed;
  }
  return merged;
}
