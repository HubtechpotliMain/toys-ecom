import type { AiErrorKind } from '../providers/failover.utils';

export interface BreakerState {
  provider: string;
  kind: AiErrorKind;
  openedAt: number;
  openUntil: number;
  message: string;
}

const DEFAULT_OPEN_MS = 15 * 60_000;
const MAX_OPEN_MS = 6 * 3_600_000;

/**
 * Per-provider circuit breaker for permanent failures (quota, billing, auth).
 * While open, the gateway makes no provider call at all, so a queue of jobs
 * cannot keep hammering an exhausted key — the free-tier incident produced up
 * to 71 failed calls in one hour for two products.
 *
 * State is per API process. With several instances each learns independently
 * after one failed call; that is acceptable and avoids a Redis dependency here.
 */
export class AiCircuitBreaker {
  private readonly states = new Map<string, BreakerState>();

  constructor(private readonly now: () => number = Date.now) {}

  trip(provider: string, kind: AiErrorKind, message: string, retryAfterMs?: number): BreakerState {
    const wait = Math.min(Math.max(retryAfterMs ?? DEFAULT_OPEN_MS, 60_000), MAX_OPEN_MS);
    const state: BreakerState = {
      provider,
      kind,
      openedAt: this.now(),
      openUntil: this.now() + wait,
      // Never keep more than a short, key-free excerpt.
      message: message.replace(/AIza[0-9A-Za-z_-]+|sk-[0-9A-Za-z_-]+/g, '<redacted>').slice(0, 300),
    };
    this.states.set(provider, state);
    return state;
  }

  /** The open state for a provider, or undefined (expired states are cleared). */
  check(provider: string): BreakerState | undefined {
    const s = this.states.get(provider);
    if (!s) return undefined;
    if (this.now() >= s.openUntil) {
      this.states.delete(provider);
      return undefined;
    }
    return s;
  }

  reset(provider: string) {
    this.states.delete(provider);
  }

  snapshot(): BreakerState[] {
    return [...this.states.keys()].map((p) => this.check(p)).filter((s): s is BreakerState => Boolean(s));
  }
}
