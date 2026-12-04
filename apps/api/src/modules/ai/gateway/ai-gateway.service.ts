import { createHash, randomUUID } from 'crypto';
import { BadRequestException, HttpException, Injectable, Logger, Optional } from '@nestjs/common';
import { AppConfigService } from '../../../config/config.service';
import { RedisService } from '../../../redis/redis.module';
import { AiPlatformRepository } from '../ai-platform.repository';
import { ProviderManagerService } from '../providers/provider-manager.service';
import { estimateTokenCost } from '../cost/token-pricing';
import {
  detectPromptInjection,
  interpolateTemplate,
  sanitizeVariables,
  truncateForLog,
} from '../security/ai-security';
import type {
  AiCompletionResult,
  AiGatewayRequest,
  AiGatewayResult,
  AiMessage,
  AiStreamEvent,
  PreparedAiRequest,
} from './gateway.types';
import { AiConcurrencyGate } from './ai-concurrency.gate';
import { resolveModelForProvider } from '../providers/model-compat';
import { resolveGeminiTier } from '../config/model-router';
import { parseAiJson } from './parse-ai-json';
import { backoffDelayMs, classifyAiError } from '../providers/failover.utils';
import { AiCircuitBreaker } from './ai-circuit-breaker';
import { ClaudeGatewayRoute } from '../claude/claude-gateway-route';
import { GatewayProviderRouting, type GatewayRoute } from './gateway-provider-routing';
import { PROVIDER_LABEL } from '../provider-selection/provider-selection.types';

@Injectable()
export class AiGatewayService {
  private readonly logger = new Logger(AiGatewayService.name);
  private readonly concurrencyGate: AiConcurrencyGate;
  private readonly breaker = new AiCircuitBreaker();

  /** Providers currently paused after a quota/billing/auth failure. */
  providerHealth() {
    return this.breaker.snapshot();
  }

  constructor(
    private readonly config: AppConfigService,
    private readonly providers: ProviderManagerService,
    private readonly repo: AiPlatformRepository,
    private readonly redis: RedisService,
    @Optional() private readonly claudeRoute?: ClaudeGatewayRoute,
    @Optional() private readonly routing?: GatewayProviderRouting,
  ) {
    this.concurrencyGate = new AiConcurrencyGate(this.config.ai.maxConcurrent);
  }

  /**
   * Admin SEO requests go to Claude when it is enabled. If Claude refuses,
   * errors, or the spend cap is reached, the request continues down the normal
   * OpenAI/Gemini chain so the admin is never left without an answer.
   */
  private async tryClaude(
    request: AiGatewayRequest,
    prepared: PreparedAiRequest,
    route?: GatewayRoute | null,
  ): Promise<{ result?: AiCompletionResult; error?: unknown } | null> {
    if (!this.claudeRoute?.handles(request, prepared, route ? 'claude' : undefined)) return null;
    try {
      return { result: await this.claudeRoute.complete(request, prepared) };
    } catch (err) {
      this.logger.warn(
        JSON.stringify({
          msg: 'ai.claude_route_fallback',
          module: request.module,
          feature: request.feature,
          status: err instanceof HttpException ? err.getStatus() : undefined,
          error: err instanceof Error ? err.message.slice(0, 300) : String(err),
        }),
      );
      return { error: err };
    }
  }

  async complete(request: AiGatewayRequest): Promise<AiGatewayResult> {
    return this.concurrencyGate.run(() => this.completeInternal(request));
  }

  private async completeInternal(request: AiGatewayRequest): Promise<AiGatewayResult> {
    const started = Date.now();
    if (!this.config.ai.enabled) {
      throw new BadRequestException('AI features are disabled (AI_ENABLED=false).');
    }
    let prepared: PreparedAiRequest;
    try {
      prepared = await this.prepareRequest(request);
    } catch (err) {
      await this.logError(request, err, Date.now() - started, '', {});
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException(err instanceof Error ? err.message : 'AI request failed');
    }

    const { correlationId } = prepared;

    try {
      if (prepared.useCache && !this.redis.isDegraded) {
        const cached = await this.redis.getJson<AiGatewayResult>(`ai:resp:${prepared.requestHash}`);
        if (cached) {
          return this.finalizeCached(request, prepared, cached, started);
        }
      }

      // AI Settings decides who answers admin seo/product/cms requests (null for every other module).
      const route = this.routing ? await this.routing.plan(request) : null;
      if (!route || route.provider === 'claude') {
        const viaClaude = await this.tryClaude(request, prepared, route);
        if (viaClaude?.result) return this.finalizeSuccess(request, prepared, viaClaude.result, started, 0);
        if (route && viaClaude?.error && !route.fallbackEnabled) {
          throw new BadRequestException(`Claude could not answer and fallback is off: ${viaClaude.error instanceof Error ? viaClaude.error.message.slice(0, 200) : String(viaClaude.error)}. Switch to OpenAI in AI Settings or turn on fallback.`);
        }
      } else {
        this.routing!.applyOpenAi(prepared, route.task);
      }

      const disallowStub =
        request.module === 'seo' ||
        request.module === 'product' ||
        request.module === 'marketing' ||
        request.module === 'media';
      let chained: Awaited<ReturnType<typeof this.completeWithFailover>>;
      try {
        chained = await this.completeWithFailover(prepared, { allowStub: disallowStub ? false : this.config.ai.allowStub });
      } catch (err) {
        // OpenAI selected and the chain failed: with fallback on, Claude gets one try.
        if (route?.provider === 'openai' && route.fallbackEnabled) {
          const viaClaude = await this.tryClaude(request, prepared, { ...route, provider: 'claude' });
          if (viaClaude?.result) return this.finalizeSuccess(request, prepared, viaClaude.result, started, 1);
        }
        if (route?.provider === 'openai') {
          throw new BadRequestException(`${PROVIDER_LABEL.openai} could not answer: ${err instanceof Error ? err.message.slice(0, 300) : String(err)}`);
        }
        throw err;
      }
      const { result, failoverAttempts } = chained;
      if (result.provider === 'stub' && disallowStub) {
        throw new BadRequestException(
          'AI returned stub provider output. Configure OPENAI_API_KEY or GEMINI_API_KEY on Railway.',
        );
      }
      return this.finalizeSuccess(request, prepared, result, started, failoverAttempts);
    } catch (err) {
      await this.logError(
        request,
        err,
        Date.now() - started,
        prepared.userPrompt,
        {
          promptTemplateId: prepared.promptTemplateId,
          promptVersionId: prepared.promptVersionId,
          promptSlug: prepared.promptSlug,
          promptVersion: prepared.promptVersion,
          preferredProvider: prepared.preferredProvider,
          model: prepared.model,
        },
      );
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException(err instanceof Error ? err.message : 'AI request failed');
    }
  }

  async *stream(request: AiGatewayRequest): AsyncIterable<AiStreamEvent> {
    if (!this.config.ai.streamEnabled) {
      yield { type: 'error', error: 'AI streaming is disabled' };
      return;
    }

    const started = Date.now();
    let prepared: PreparedAiRequest;
    try {
      prepared = await this.prepareRequest(request);
    } catch (err) {
      yield {
        type: 'error',
        error: err instanceof Error ? err.message : 'Failed to prepare request',
      };
      return;
    }

    const dbProviders = (await this.repo.listProviders()).map((p) => ({
      code: p.code,
      priority: p.priority,
      enabled: p.isEnabled,
    }));
    const chain = this.providers.resolveChain(prepared.preferredProvider, dbProviders);
    const streamable = chain.filter((a) => typeof a.stream === 'function');
    const adapters = streamable.length ? streamable : chain;

    let lastError: unknown;
    for (const adapter of adapters) {
      try {
        let content = '';
        const streamModel = resolveModelForProvider(adapter.code, prepared.model, {
          openai: this.config.ai.openaiModel,
          gemini: prepared.model?.startsWith('gemini-')
            ? prepared.model
            : this.config.ai.geminiSmartModel,
        });
        const gen = adapter.stream!({
          messages: prepared.messages,
          model: streamModel,
          temperature: prepared.temperature ?? 0.4,
          maxTokens: prepared.maxTokens,
          responseFormat: prepared.responseFormat,
        });
        for await (const chunk of gen) {
          content += chunk;
          yield { type: 'chunk', content: chunk, correlationId: prepared.correlationId };
        }

        const promptTokens = Math.ceil(prepared.userPrompt.length / 4);
        const completionTokens = Math.ceil(content.length / 4);
        const result: AiCompletionResult = {
          content,
          model: streamModel,
          provider: adapter.code,
          promptTokens,
          completionTokens,
          totalTokens: promptTokens + completionTokens,
        };

        await this.repo.createRequestLog({
          correlationId: prepared.correlationId,
          module: request.module,
          feature: request.feature,
          promptTemplateId: prepared.promptTemplateId,
          promptVersionId: prepared.promptVersionId,
          promptSlug: prepared.promptSlug ?? null,
          promptVersion: prepared.promptVersion ?? null,
          provider: result.provider,
          model: result.model,
          status: 'success',
          latencyMs: Date.now() - started,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          totalTokens: result.totalTokens,
          estimatedCost: estimateTokenCost(
            result.model,
            result.promptTokens,
            result.completionTokens,
          ).toFixed(6),
          cacheHit: false,
          requestHash: prepared.requestHash,
          sanitizedRequest: truncateForLog(prepared.userPrompt),
          response: truncateForLog(content),
          userId: request.userId ?? null,
          metadata: { ...(request.metadata ?? {}), streamed: true },
        });

        yield {
          type: 'done',
          correlationId: prepared.correlationId,
          provider: result.provider,
          model: result.model,
          content,
        };
        return;
      } catch (err) {
        lastError = err;
        this.logger.warn(
          `AI stream ${adapter.code} failed: ${err instanceof Error ? err.message : err}`,
        );
      }
    }

    yield {
      type: 'error',
      correlationId: prepared.correlationId,
      error: lastError instanceof Error ? lastError.message : 'AI stream failed',
    };
  }

  private async prepareRequest(request: AiGatewayRequest): Promise<PreparedAiRequest> {
    const correlationId = request.correlationId ?? randomUUID();
    const variables = sanitizeVariables(request.variables);
    let promptSlug = request.promptSlug;
    let promptVersion: number | undefined;
    let promptTemplateId: string | undefined;
    let promptVersionId: string | undefined;
    let versionStatus: string | undefined;
    let systemPrompt = '';
    let userPrompt = '';
    let temperature = request.temperature;
    let maxTokens = request.maxTokens;
    let responseFormat = request.responseFormat ?? 'json';
    let preferredProvider = request.provider;
    let model = request.model;
    let messages: AiMessage[];

    if (request.promptSlug || request.promptVersionId) {
      let version;
      let template;

      if (request.promptVersionId) {
        const [v] = await this.repo.findVersionById(request.promptVersionId);
        if (!v) throw new BadRequestException('Prompt version not found');
        version = v;
        const [t] = await this.repo.findTemplateById(v.templateId);
        if (!t) throw new BadRequestException('Prompt template not found');
        template = t;
        if (request.promptSlug && request.promptSlug !== t.slug) {
          throw new BadRequestException('promptSlug does not match version template');
        }
      } else {
        const [t] = await this.repo.findTemplateBySlug(request.promptSlug!);
        if (!t) throw new BadRequestException(`Unknown prompt: ${request.promptSlug}`);
        template = t;
        const [v] = await this.repo.findProductionVersion(t.id);
        if (!v) throw new BadRequestException(`No production version for prompt: ${request.promptSlug}`);
        version = v;
      }

      promptTemplateId = template.id;
      promptVersionId = version.id;
      promptSlug = template.slug;
      promptVersion = version.version;
      versionStatus = version.status;
      systemPrompt = version.systemPrompt;
      userPrompt = interpolateTemplate(version.userPromptTemplate, variables);
      temperature ??= Number(version.temperature);
      maxTokens ??= version.maxTokens ?? undefined;
      responseFormat = (version.responseFormat as 'json' | 'text') ?? responseFormat;
      // Prefer DB provider only when that provider is actually live (Gemini-only installs
      // must not stick to seeded "openai" + gpt-4o-mini).
      if (!preferredProvider && version.provider) {
        const candidate = version.provider as typeof preferredProvider & string;
        const adapter = this.providers.get(candidate as never);
        if (adapter?.isConfigured() && this.providers.isEnabled(candidate as never)) {
          preferredProvider = candidate;
        }
      }
      if (!model && version.model) {
        const live = this.providers.resolveChain(preferredProvider, undefined, {
          allowStub: false,
        });
        const active = live[0]?.code;
        const incompatible =
          (active === 'gemini' && /^(gpt-|o[0-9])/i.test(version.model)) ||
          (active === 'openai' && /^gemini-/i.test(version.model));
        if (!incompatible) {
          model = version.model;
        }
      }

      messages = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ];
    } else if (request.messages?.length) {
      messages = request.messages.map((m) => ({
        role: m.role,
        content: truncateForLog(m.content, 16_000),
      }));
      userPrompt = messages.map((m) => m.content).join('\n');
    } else {
      throw new BadRequestException('promptSlug or messages required');
    }

    const combined = messages.map((m) => m.content).join('\n');
    const injection = detectPromptInjection(combined);
    if (injection.flagged) {
      this.logger.warn(
        `Prompt injection heuristics matched (${correlationId}): ${injection.matches.join(', ')}`,
      );
      if (request.strictSecurity ?? this.config.ai.strictSecurity) {
        throw new BadRequestException('Request blocked by AI security policy');
      }
    }

    // Default / remap model to whatever provider will actually run.
    // Gemini: pick fast vs smart from module/feature (content vs customer chat).
    {
      const live = this.providers.resolveChain(preferredProvider, undefined, {
        allowStub: this.config.ai.allowStub,
      });
      const active = live[0]?.code ?? preferredProvider ?? this.config.ai.defaultProvider;
      const geminiTier = resolveGeminiTier(request.module, request.feature);
      const geminiDefault =
        geminiTier === 'smart'
          ? this.config.ai.geminiSmartModel
          : this.config.ai.geminiFastModel;
      model = resolveModelForProvider(active, model, {
        openai: this.config.ai.openaiModel,
        gemini: geminiDefault,
      });
      this.logger.log(
        JSON.stringify({
          msg: 'ai.model_route',
          module: request.module,
          feature: request.feature,
          provider: active,
          geminiTier: active === 'gemini' ? geminiTier : undefined,
          model,
        }),
      );
    }
    // Hash only — do not force stub when no live provider; completeWithFailover enforces that.
    let providerCode = preferredProvider ?? this.config.ai.defaultProvider;
    try {
      providerCode = this.providers.resolve(preferredProvider, {
        allowStub: this.config.ai.allowStub,
      }).code;
    } catch {
      providerCode = preferredProvider ?? this.config.ai.defaultProvider;
    }
    const requestHash = createHash('sha256')
      .update(
        `${promptSlug ?? ''}|${promptVersionId ?? ''}|${JSON.stringify(variables)}|${request.metadata?.entityId ?? ''}|${providerCode}|${model}|${responseFormat}`,
      )
      .digest('hex')
      .slice(0, 32);

    const useCache =
      this.config.ai.cacheEnabled &&
      !request.skipCache &&
      request.module !== 'seo' &&
      versionStatus === 'production' &&
      Boolean(promptSlug);

    return {
      correlationId,
      messages,
      images: request.images,
      variables,
      promptSlug,
      promptVersion,
      promptTemplateId,
      promptVersionId,
      versionStatus,
      systemPrompt,
      userPrompt,
      temperature,
      maxTokens,
      responseFormat,
      preferredProvider,
      model,
      requestHash,
      useCache,
      injection,
    };
  }

  private async completeWithFailover(
    prepared: PreparedAiRequest,
    opts?: { allowStub?: boolean },
  ) {
    const dbProviders = (await this.repo.listProviders()).map((p) => ({
      code: p.code,
      priority: p.priority,
      enabled: p.isEnabled,
    }));
    const chain = this.providers.resolveChain(
      prepared.preferredProvider,
      dbProviders,
      { allowStub: opts?.allowStub ?? false },
    );
    if (!chain.length) {
      throw new Error(
        'No AI providers available. Configure OPENAI_API_KEY or GEMINI_API_KEY (set AI_ALLOW_STUB=false in production).',
      );
    }

    const maxAttempts = this.config.ai.maxRetries + 1;
    let lastError: unknown;
    let failoverAttempts = 0;
    // Last failure per provider. Without this, the logged error was only the final provider's
    // (e.g. "gemini is paused") and hid why the first provider (OpenAI) had failed.
    const failures = new Map<string, string>();

    for (const adapter of chain) {
      // Never use stub for SEO / catalog content even if allowStub slipped into chain.
      if (adapter.code === 'stub' && (opts?.allowStub === false || prepared.promptSlug?.startsWith('seo.'))) {
        continue;
      }
      // Quota/billing/auth already failed for this provider: don't call it again.
      const open = this.breaker.check(adapter.code);
      if (open) {
        lastError = new Error(
          `${adapter.code} is paused (${open.kind}) until ${new Date(open.openUntil).toISOString()} — ${open.message}`,
        );
        failures.set(adapter.code, (lastError as Error).message);
        continue;
      }
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const model = resolveModelForProvider(adapter.code, prepared.model, {
            openai: this.config.ai.openaiModel,
            // Prefer the model already chosen by tier routing in prepareRequest.
            gemini: prepared.model?.startsWith('gemini-')
              ? prepared.model
              : this.config.ai.geminiSmartModel,
          });
          const result = await adapter.complete({
            messages: prepared.messages,
            images: prepared.images,
            model,
            temperature: prepared.temperature ?? 0.4,
            maxTokens: prepared.maxTokens,
            responseFormat: prepared.responseFormat,
            reasoningEffort: adapter.code === 'openai' ? prepared.reasoningEffort : undefined,
          });
          this.logger.log(
            JSON.stringify({
              msg: 'ai.complete',
              provider: result.provider,
              model: result.model,
              promptSlug: prepared.promptSlug,
              promptTokens: result.promptTokens,
              completionTokens: result.completionTokens,
              attempt,
            }),
          );
          return { result, failoverAttempts };
        } catch (err) {
          lastError = err;
          failures.set(adapter.code, err instanceof Error ? err.message : String(err));
          failoverAttempts += 1;
          this.logger.warn(
            `AI provider ${adapter.code} attempt ${attempt}/${maxAttempts} failed: ${err instanceof Error ? err.message : err}`,
          );
          const cls = classifyAiError(err);
          if (cls.permanent) {
            const state = this.breaker.trip(
              adapter.code,
              cls.kind,
              err instanceof Error ? err.message : String(err),
              cls.retryAfterMs,
            );
            this.logger.error(
              JSON.stringify({
                msg: 'ai.circuit_open',
                provider: adapter.code,
                kind: cls.kind,
                freeTier: cls.freeTier,
                openUntil: new Date(state.openUntil).toISOString(),
              }),
            );
            break;
          }
          if (!cls.retryable) break;
          // A long provider-advised wait is not worth blocking this request on.
          if (cls.retryAfterMs && cls.retryAfterMs > 10_000) break;
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, cls.retryAfterMs ?? backoffDelayMs(attempt)));
          }
        }
      }
    }

    if (failures.size > 1) {
      // Keep the last provider's text intact (callers classify on it) and prepend the others.
      const earlier = [...failures.entries()].slice(0, -1).map(([p, m]) => `${p}: ${m.slice(0, 200)}`);
      throw new Error(`${(lastError as Error)?.message ?? 'AI provider failed'} [earlier provider failures — ${earlier.join(' | ')}]`);
    }
    throw lastError instanceof Error ? lastError : new Error('AI provider failed');
  }

  private async finalizeCached(
    request: AiGatewayRequest,
    prepared: PreparedAiRequest,
    cached: AiGatewayResult,
    started: number,
  ) {
    const latencyMs = Date.now() - started;
    const [log] = await this.repo.createRequestLog({
      correlationId: prepared.correlationId,
      module: request.module,
      feature: request.feature,
      promptTemplateId: prepared.promptTemplateId,
      promptVersionId: prepared.promptVersionId,
      promptSlug: prepared.promptSlug ?? null,
      promptVersion: prepared.promptVersion ?? null,
      provider: cached.provider,
      model: cached.model,
      status: 'success',
      latencyMs,
      promptTokens: cached.promptTokens,
      completionTokens: cached.completionTokens,
      totalTokens: cached.totalTokens,
      estimatedCost: cached.estimatedCost.toFixed(6),
      cacheHit: true,
      requestHash: prepared.requestHash,
      sanitizedRequest: truncateForLog(prepared.userPrompt),
      response: truncateForLog(cached.content),
      userId: request.userId ?? null,
      metadata: { ...(request.metadata ?? {}), cacheHit: true },
    });
    return {
      ...cached,
      correlationId: prepared.correlationId,
      latencyMs,
      cacheHit: true,
      logId: log?.id,
    };
  }

  private async finalizeSuccess(
    request: AiGatewayRequest,
    prepared: PreparedAiRequest,
    result: AiCompletionResult,
    started: number,
    failoverAttempts: number,
  ) {
    let parsed: unknown;
    if (prepared.responseFormat === 'json') {
      try {
        parsed = parseAiJson(result.content);
      } catch (err) {
        this.logger.warn(
          JSON.stringify({
            msg: 'ai.invalid_json',
            provider: result.provider,
            model: result.model,
            promptSlug: prepared.promptSlug,
            contentPreview: (result.content ?? '').slice(0, 400),
            error: err instanceof Error ? err.message : String(err),
          }),
        );
        throw new BadRequestException(
          err instanceof Error ? err.message : 'AI returned invalid JSON',
        );
      }
    }

    const estimatedCost = estimateTokenCost(
      result.model,
      result.promptTokens,
      result.completionTokens,
    );
    const latencyMs = Date.now() - started;

    const gatewayResult: AiGatewayResult = {
      correlationId: prepared.correlationId,
      content: result.content,
      parsed,
      provider: result.provider,
      model: result.model,
      promptSlug: prepared.promptSlug,
      promptVersion: prepared.promptVersion,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      totalTokens: result.totalTokens,
      estimatedCost,
      latencyMs,
      cacheHit: false,
    };

    if (prepared.useCache && !this.redis.isDegraded) {
      await this.redis.setJson(
        `ai:resp:${prepared.requestHash}`,
        gatewayResult,
        this.config.ai.cacheTtlSeconds,
      );
    }

    const [log] = await this.repo.createRequestLog({
      correlationId: prepared.correlationId,
      module: request.module,
      feature: request.feature,
      promptTemplateId: prepared.promptTemplateId,
      promptVersionId: prepared.promptVersionId,
      promptSlug: prepared.promptSlug ?? null,
      promptVersion: prepared.promptVersion ?? null,
      provider: result.provider,
      model: result.model,
      status: 'success',
      latencyMs,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      totalTokens: result.totalTokens,
      estimatedCost: estimatedCost.toFixed(6),
      cacheHit: false,
      requestHash: prepared.requestHash,
      sanitizedRequest: truncateForLog(prepared.userPrompt),
      response: truncateForLog(result.content),
      userId: request.userId ?? null,
      metadata: {
        ...(request.metadata ?? {}),
        injectionFlagged: prepared.injection.flagged,
        failoverAttempts,
      },
    });

    return { ...gatewayResult, logId: log?.id };
  }

  private async logError(
    request: AiGatewayRequest,
    err: unknown,
    latencyMs: number,
    userPrompt: string,
    ctx: {
      promptTemplateId?: string;
      promptVersionId?: string;
      promptSlug?: string;
      promptVersion?: number;
      preferredProvider?: string;
      model?: string;
    },
  ) {
    const message = err instanceof Error ? err.message : 'AI request failed';
    try {
      await this.repo.createRequestLog({
        correlationId: request.correlationId ?? randomUUID(),
        module: request.module,
        feature: request.feature,
        promptTemplateId: ctx.promptTemplateId,
        promptVersionId: ctx.promptVersionId,
        promptSlug: ctx.promptSlug ?? null,
        promptVersion: ctx.promptVersion ?? null,
        provider: ctx.preferredProvider ?? this.config.ai.defaultProvider,
        model: ctx.model ?? null,
        status: 'error',
        latencyMs,
        error: truncateForLog(message, 1000),
        sanitizedRequest: truncateForLog(userPrompt || JSON.stringify(request.variables ?? {})),
        userId: request.userId ?? null,
        metadata: request.metadata ?? {},
      });
    } catch (logErr) {
      this.logger.error(`Failed to persist AI error log: ${logErr}`);
    }
  }
}
