export type CircuitState = 'closed' | 'open' | 'half_open';

const FAILURE_THRESHOLD = 5;
const OPEN_COOLDOWN_MS = 60_000;

const QUOTA_PATTERNS = [
  /max requests limit/i,
  /ERR max requests/i,
  /OOM command not allowed/i,
];

const CONNECTION_PATTERNS = [
  /ECONNREFUSED/i,
  /ETIMEDOUT/i,
  /ECONNRESET/i,
  /ENOTFOUND/i,
  /Connection is closed/i,
  /Stream isn't writeable/i,
  /command timed out/i,
];

export function isRedisFailure(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    QUOTA_PATTERNS.some((p) => p.test(msg)) ||
    CONNECTION_PATTERNS.some((p) => p.test(msg))
  );
}

export function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return QUOTA_PATTERNS.some((p) => p.test(msg));
}

/**
 * Netflix-style circuit breaker for Redis.
 * CLOSED → 5 consecutive failures → OPEN (skip all Redis for 60s)
 * → HALF_OPEN (one probe) → CLOSED or OPEN again.
 */
export class RedisCircuitBreaker {
  private state: CircuitState = 'closed';
  private consecutiveFailures = 0;
  private openedAt = 0;
  private halfOpenInFlight = false;
  private loggedOpen = false;
  private quotaExceeded = false;

  getStatus(): CircuitState {
    this.maybeTransitionToHalfOpen();
    return this.state;
  }

  getQuotaExceeded(): boolean {
    return this.quotaExceeded;
  }

  /** True when callers must skip Redis I/O entirely. */
  isOpen(): boolean {
    this.maybeTransitionToHalfOpen();
    if (this.state === 'open') return true;
    if (this.state === 'half_open' && this.halfOpenInFlight) return true;
    return false;
  }

  /** Allow at most one probe while half-open. */
  tryAcquireHalfOpenProbe(): boolean {
    this.maybeTransitionToHalfOpen();
    if (this.state === 'closed') return true;
    if (this.state === 'open') return false;
    if (this.state === 'half_open' && !this.halfOpenInFlight) {
      this.halfOpenInFlight = true;
      return true;
    }
    return false;
  }

  /**
   * @param op the operation that succeeded. A quota is a rolling window, not a
   * permanent state, so a real command getting through means the window has
   * reset — but only a *real* command proves that. PING is quota-exempt on
   * Upstash and answers happily while every GET/SET is being rejected, which is
   * why the boot probe does a SET/GET/DEL round-trip rather than a ping. Letting
   * a successful ping clear the flag would reopen exactly the hole that probe
   * closes.
   */
  recordSuccess(op?: string): void {
    this.consecutiveFailures = 0;
    this.halfOpenInFlight = false;
    if (op !== undefined && op !== 'ping') {
      // Previously never cleared. One quota error therefore pinned `isDegraded`
      // for the lifetime of the process: the circuit itself closed and Redis
      // I/O resumed, while every job silently returned null from addJob and
      // rate limiting stayed failed-open until someone restarted the service.
      this.quotaExceeded = false;
    }
    if (this.state !== 'closed') {
      this.state = 'closed';
      this.loggedOpen = false;
    }
  }

  recordFailure(err: unknown): void {
    if (isQuotaError(err)) this.quotaExceeded = true;
    if (!isRedisFailure(err) && this.state === 'closed') {
      // Non-transient errors still count — treat unknown Redis errors as failures.
    }
    this.consecutiveFailures += 1;
    this.halfOpenInFlight = false;

    if (this.state === 'half_open') {
      this.tripOpen();
      return;
    }

    if (this.consecutiveFailures >= FAILURE_THRESHOLD) {
      this.tripOpen();
    }
  }

  /**
   * Back to a clean slate. Used when the process reconnects to a different
   * Redis client entirely — failures recorded against the old, unreachable
   * backend say nothing about the new one.
   */
  reset(): void {
    this.state = 'closed';
    this.consecutiveFailures = 0;
    this.halfOpenInFlight = false;
    this.loggedOpen = false;
    this.quotaExceeded = false;
    this.openedAt = 0;
  }

  private tripOpen(): void {
    this.state = 'open';
    this.openedAt = Date.now();
  }

  /** Returns true the first time we enter OPEN (for one-shot logging). */
  consumeOpenLog(): boolean {
    if (this.state === 'open' && !this.loggedOpen) {
      this.loggedOpen = true;
      return true;
    }
    return false;
  }

  private maybeTransitionToHalfOpen(): void {
    if (this.state === 'open' && Date.now() - this.openedAt >= OPEN_COOLDOWN_MS) {
      this.state = 'half_open';
      this.halfOpenInFlight = false;
      this.loggedOpen = false;
    }
  }
}
