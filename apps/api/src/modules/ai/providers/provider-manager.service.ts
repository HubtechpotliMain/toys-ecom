import { Injectable, Logger } from '@nestjs/common';
import type { AiProviderAdapter, AiProviderCode } from '../gateway/gateway.types';
import { OpenAiProviderAdapter } from './openai.adapter';
import { GeminiProviderAdapter } from './gemini.adapter';
import { StubProviderAdapter } from './stub.adapter';
import { AppConfigService } from '../../../config/config.service';
import { buildProviderOrder } from './failover.utils';

/** Placeholder adapters — not yet live; registered for priority / config readiness. */
class UnconfiguredProvider implements AiProviderAdapter {
  constructor(readonly code: AiProviderCode) {}
  isConfigured() {
    return false;
  }
  async complete(): Promise<never> {
    throw new Error(`Provider "${this.code}" is not implemented yet`);
  }
}

@Injectable()
export class ProviderManagerService {
  private readonly logger = new Logger(ProviderManagerService.name);
  private readonly adapters: Map<AiProviderCode, AiProviderAdapter>;

  constructor(
    private readonly config: AppConfigService,
    openai: OpenAiProviderAdapter,
    gemini: GeminiProviderAdapter,
    stub: StubProviderAdapter,
  ) {
    this.adapters = new Map<AiProviderCode, AiProviderAdapter>([
      ['openai', openai],
      ['gemini', gemini],
      ['stub', stub],
      ['claude', new UnconfiguredProvider('claude')],
      ['deepseek', new UnconfiguredProvider('deepseek')],
      ['openrouter', new UnconfiguredProvider('openrouter')],
    ]);
  }

  list() {
    return [...this.adapters.values()].map((a) => ({
      code: a.code,
      configured: a.isConfigured(),
      enabled: this.isEnabled(a.code),
    }));
  }

  get(code: AiProviderCode): AiProviderAdapter | undefined {
    return this.adapters.get(code);
  }

  isEnabled(code: AiProviderCode): boolean {
    if (code === 'stub') return this.config.ai.allowStub;
    if (code === 'openai') return this.config.ai.openaiEnabled;
    if (code === 'gemini') return this.config.ai.geminiEnabled;
    return false;
  }

  /**
   * Resolve provider: explicit → default → priority among configured.
   */
  resolve(preferred?: AiProviderCode): AiProviderAdapter {
    const chain = this.resolveChain(preferred);
    if (chain.length) return chain[0]!;
    this.logger.warn('No configured AI provider; falling back to stub');
    return this.adapters.get('stub')!;
  }

  resolveChain(
    preferred?: AiProviderCode,
    dbProviders?: Array<{ code: string; priority: number; enabled: boolean }>,
  ): AiProviderAdapter[] {
    const order = buildProviderOrder(
      preferred,
      this.config.ai.defaultProvider,
      dbProviders ?? [],
    );
    const chain: AiProviderAdapter[] = [];
    const tried = new Set<string>();

    for (const code of order) {
      if (tried.has(code)) continue;
      tried.add(code);
      const adapter = this.adapters.get(code);
      if (!adapter) continue;
      if (!this.isEnabled(code)) continue;
      if (!adapter.isConfigured()) continue;
      chain.push(adapter);
    }

    return chain;
  }
}
