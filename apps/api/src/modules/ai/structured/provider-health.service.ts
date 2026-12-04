import { Injectable } from '@nestjs/common';
import { AiCircuitBreaker, type BreakerState } from '../gateway/ai-circuit-breaker';
import type { AiErrorInfo } from '../claude/alt-gallery/openai-errors';
import type { AiProvider } from '../provider-selection/provider-selection.types';

export interface ProviderLastError {
  kind: AiErrorInfo['kind'];
  message: string;
  at: string;
}

/**
 * Health of the two admin-content providers, per API/worker process.
 *
 * A permanent billing or auth error opens a breaker for that provider (15
 * minutes by default), exactly as the gateway does for its chain, so a queue
 * of products cannot keep hammering an exhausted key. A successful call or a
 * successful "Test connection" closes it.
 */
@Injectable()
export class ProviderHealthService {
  private readonly breaker = new AiCircuitBreaker();
  private readonly lastErrors = new Map<AiProvider, ProviderLastError>();

  recordFailure(provider: AiProvider, info: AiErrorInfo) {
    this.lastErrors.set(provider, { kind: info.kind, message: info.message.slice(0, 300), at: new Date().toISOString() });
    if (info.kind === 'billing' || info.kind === 'auth') {
      this.breaker.trip(provider, info.kind === 'billing' ? 'billing' : 'auth', info.message, info.retryAfterMs ?? undefined);
    }
  }

  recordSuccess(provider: AiProvider) {
    this.breaker.reset(provider);
    this.lastErrors.delete(provider);
  }

  /** The open breaker for a provider, if any. */
  open(provider: AiProvider): BreakerState | undefined {
    return this.breaker.check(provider);
  }

  lastError(provider: AiProvider): ProviderLastError | null {
    return this.lastErrors.get(provider) ?? null;
  }
}
