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

    const configured = this.list().filter((p) => p.configured && p.enabled);
    this.logger.log(
      `AI providers ready: ${configured.map((p) => p.code).join(', ') || 'NONE'} | allowStub=${this.config.ai.allowStub}`,
    );
    this.logger.log(
      `[startup] Gemini fast=${this.config.ai.geminiFastModel} smart=${this.config.ai.geminiSmartModel} fallback=${this.config.ai.geminiFallbackModel} key=${this.config.ai.geminiEnabled ? 'set' : 'MISSING'}`,
    );
    this.logger.log(
      `[startup] OpenAI model=${this.config.ai.openaiModel} key=${this.config.ai.openaiEnabled ? 'set' : 'MISSING'}`,
    );

    if (this.config.ai.defaultProvider === 'gemini') {
      if (!this.config.ai.geminiApiKey) {
        this.logger.error(
          '[startup] AI_DEFAULT_PROVIDER=gemini but GEMINI_API_KEY / GOOGLE_API_KEY is missing. Set a key on Railway.',
        );
      }
      if (!this.config.ai.geminiFastModel?.trim() || !this.config.ai.geminiSmartModel?.trim()) {
        this.logger.error(
          '[startup] GEMINI_FAST_MODEL / GEMINI_SMART_MODEL missing. Example: gemini-3.5-flash + gemini-3.6-flash.',
        );
      }
    }

    if (!configured.some((p) => p.code === 'openai' || p.code === 'gemini')) {
      this.logger.error(
        'No live AI provider configured. Set OPENAI_API_KEY and/or GEMINI_API_KEY (GOOGLE_API_KEY). Stub SEO is blocked.',
      );
    }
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

  hasLiveProvider(): boolean {
    return (
      (this.config.ai.openaiEnabled && Boolean(this.adapters.get('openai')?.isConfigured())) ||
      (this.config.ai.geminiEnabled && Boolean(this.adapters.get('gemini')?.isConfigured()))
    );
  }

  /**
   * Resolve provider: explicit → default → priority among configured.
   * Never silently fall back to stub when stub is disabled.
   */
  resolve(preferred?: AiProviderCode, opts?: { allowStub?: boolean }): AiProviderAdapter {
    const chain = this.resolveChain(preferred, undefined, opts);
    if (chain.length) return chain[0]!;
    throw new Error(
      'No AI providers available. Set OPENAI_API_KEY or GEMINI_API_KEY on the API service.',
    );
  }

  resolveChain(
    preferred?: AiProviderCode,
    dbProviders?: Array<{ code: string; priority: number; enabled: boolean }>,
    opts?: { allowStub?: boolean },
  ): AiProviderAdapter[] {
    const allowStub = opts?.allowStub === true && this.config.ai.allowStub;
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
      if (code === 'stub' && !allowStub) continue;

      const adapter = this.adapters.get(code);
      if (!adapter) continue;
      if (!this.isEnabled(code)) continue;
      if (!adapter.isConfigured()) continue;
      chain.push(adapter);
    }

    return chain;
  }
}
