/**
 * Minimal in-process circuit breaker.
 *
 * Opens after `threshold` consecutive failures and rejects fast for `cooldownMs`,
 * then lets one probe through (half-open). Per-process on purpose: at 5-20
 * orders a day a shared breaker would be infrastructure for no benefit, and a
 * second instance simply learns the outage on its own.
 */
export class CircuitBreaker {
  private failures = 0;
  private openedAt: number | null = null;

  constructor(
    private readonly threshold = 5,
    private readonly cooldownMs = 30_000,
    private readonly now: () => number = Date.now,
  ) {}

  get state(): 'closed' | 'open' | 'half-open' {
    if (this.openedAt === null) return 'closed';
    return this.now() - this.openedAt >= this.cooldownMs ? 'half-open' : 'open';
  }

  /** False while open. Half-open lets exactly the next call through as a probe. */
  canPass(): boolean {
    const s = this.state;
    if (s === 'half-open') {
      // Re-arm so only one probe runs per cooldown window.
      this.openedAt = this.now();
      return true;
    }
    return s === 'closed';
  }

  success(): void {
    this.failures = 0;
    this.openedAt = null;
  }

  failure(): void {
    this.failures += 1;
    if (this.failures >= this.threshold) this.openedAt = this.now();
  }

  /** Seconds until the next probe is allowed; 0 when not open. */
  retryInSeconds(): number {
    if (this.openedAt === null) return 0;
    return Math.max(0, Math.ceil((this.cooldownMs - (this.now() - this.openedAt)) / 1000));
  }
}
