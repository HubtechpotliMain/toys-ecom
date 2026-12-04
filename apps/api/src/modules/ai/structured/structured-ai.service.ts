import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { classifyAiError, type AiErrorInfo } from '../claude/alt-gallery/openai-errors';
import { ProviderSelectionService } from '../provider-selection/provider-selection.service';
import { PROVIDER_LABEL, otherProvider, type AiProvider, type AiTask } from '../provider-selection/provider-selection.types';
import { ClaudeStructuredClient } from './claude-structured.client';
import { OpenAiStructuredClient } from './openai-structured.client';
import { ProviderHealthService } from './provider-health.service';
import type { StructuredAiClient } from './structured-ai.types';

export interface RunOutcome<R> {
  value: R;
  provider: AiProvider;
  /** The provider that failed (or was unusable) before `provider` answered. */
  fellBackFrom?: AiProvider;
}

export interface RunOptions {
  /** Called for an attempt that threw, before any fallback, so it can be logged with the real provider. */
  onFailedAttempt?: (provider: AiProvider, err: unknown, info: AiErrorInfo) => Promise<void> | void;
  /** Force a provider (e.g. collecting a batch that Claude ran); skips selection and fallback. */
  provider?: AiProvider;
}

/**
 * Routes one admin AI task to the selected provider.
 *
 * The engine passes a `call(provider, client)` that checks its budget, makes
 * the request and logs it; this service only decides who answers. On a
 * permanent billing or auth error with fallback enabled it retries once on
 * the other provider (both attempts are logged by the engine). Without
 * fallback the admin gets a message that says what to do.
 */
@Injectable()
export class StructuredAiService {
  private readonly logger = new Logger(StructuredAiService.name);

  constructor(
    private readonly selection: ProviderSelectionService,
    private readonly health: ProviderHealthService,
    private readonly claude: ClaudeStructuredClient,
    private readonly openai: OpenAiStructuredClient,
  ) {}

  client(provider: AiProvider): StructuredAiClient {
    return provider === 'openai' ? this.openai : this.claude;
  }

  async run<R>(task: AiTask, call: (provider: AiProvider, client: StructuredAiClient) => Promise<R>, opts: RunOptions = {}): Promise<RunOutcome<R>> {
    if (opts.provider) {
      return { value: await this.attempt(opts.provider, call, opts), provider: opts.provider };
    }
    const resolved = await this.selection.resolve(task);
    const first = resolved.provider;
    try {
      const value = await this.attempt(first, call, opts);
      return { value, provider: first, ...(resolved.fellBackFrom ? { fellBackFrom: resolved.fellBackFrom } : {}) };
    } catch (err) {
      const info = classifyAiError(first, err);
      const permanent = info.kind === 'billing' || info.kind === 'auth';
      if (!permanent) throw err;
      const other = otherProvider(first);
      if (resolved.fallbackEnabled && !resolved.fellBackFrom && this.selection.usable(other)) {
        this.logger.warn(JSON.stringify({ msg: 'ai.provider_fallback', task, from: first, to: other, kind: info.kind }));
        try {
          const value = await this.attempt(other, call, opts);
          return { value, provider: other, fellBackFrom: first };
        } catch (err2) {
          const info2 = classifyAiError(other, err2);
          if (info2.kind === 'billing' || info2.kind === 'auth') throw permanentError(other, info2);
          throw err2;
        }
      }
      throw permanentError(first, info);
    }
  }

  private async attempt<R>(provider: AiProvider, call: (provider: AiProvider, client: StructuredAiClient) => Promise<R>, opts: RunOptions): Promise<R> {
    try {
      const value = await call(provider, this.client(provider));
      this.health.recordSuccess(provider);
      return value;
    } catch (err) {
      const info = classifyAiError(provider, err);
      // Our own spend cap and bad requests say nothing about the provider's health.
      if (info.kind !== 'spend_cap' && info.kind !== 'invalid_request') this.health.recordFailure(provider, info);
      await opts.onFailedAttempt?.(provider, err, info);
      throw err;
    }
  }
}

/** The admin-facing error for a provider that is out of credit or rejects its key. */
export function permanentError(provider: AiProvider, info: AiErrorInfo): HttpException {
  const label = PROVIDER_LABEL[provider];
  const other = PROVIDER_LABEL[otherProvider(provider)];
  const message =
    info.kind === 'billing'
      ? `${label} credit exhausted — switch to ${other} in AI Settings (or turn on fallback), or add credit and use Test connection.`
      : `${label} rejected the API key — check it on Railway, or switch to ${other} in AI Settings.`;
  return new HttpException(
    { statusCode: HttpStatus.SERVICE_UNAVAILABLE, code: info.kind === 'billing' ? 'AI_PROVIDER_BILLING' : 'AI_PROVIDER_AUTH', provider, message },
    HttpStatus.SERVICE_UNAVAILABLE,
  );
}
