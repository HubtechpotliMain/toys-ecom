import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type Anthropic from '@anthropic-ai/sdk';
import { ClaudeClientService } from './claude-client.service';
import { ClaudeContentService } from './claude-content.service';
import { ClaudeRepository } from './claude.repository';
import { claudeCostUsd, usageFromSdk } from './claude-pricing';
import { parseAiJson } from '../gateway/parse-ai-json';
import type { AiCompletionResult, AiGatewayRequest, PreparedAiRequest } from '../gateway/gateway.types';
import { GATEWAY_MODULE_TASK, type AiProvider } from '../provider-selection/provider-selection.types';

/**
 * Gateway modules Claude answers when it is enabled. Only admin SEO work is
 * routed here: customer chat and the other storefront features stay on the
 * OpenAI/Gemini chain, so customer traffic can never spend the Claude credit.
 */
export const CLAUDE_GATEWAY_MODULES: ReadonlySet<string> = new Set(['seo']);
/** Modules AI Settings can route to Claude (seo, product complete, CMS long-form). */
export const CLAUDE_SELECTABLE_MODULES: ReadonlySet<string> = new Set(Object.keys(GATEWAY_MODULE_TASK));

/** SEO metadata is short; adaptive thinking counts toward this limit. */
const MAX_TOKENS = 4_096;
/** Upper-bound planning figures for the spend-cap check before each call. */
const EST_INPUT_TOKENS = 1_500;
const EST_OUTPUT_TOKENS = MAX_TOKENS;

export class ClaudeGatewayError extends Error {}

/**
 * Lets the AI gateway send selected modules to Claude instead of OpenAI/Gemini.
 *
 * Every call checks the Claude spend cap first. The gateway records the
 * successful call in ai_request_logs with provider "claude", which is what the
 * cap sums. A reply that is billed but unusable (refusal, cut off) is recorded
 * here, so its cost still counts toward the cap.
 */
@Injectable()
export class ClaudeGatewayRoute {
  private readonly logger = new Logger(ClaudeGatewayRoute.name);

  constructor(
    private readonly claude: ClaudeClientService,
    private readonly content: ClaudeContentService,
    private readonly repo: ClaudeRepository,
  ) {}

  /**
   * True when this request should go to Claude. `selected` is the AI Settings
   * choice for the request's task (undefined without the selection service:
   * the original SEO-only behaviour). OpenAI selected means false.
   */
  handles(request: AiGatewayRequest, prepared: PreparedAiRequest, selected?: AiProvider): boolean {
    if (!this.claude.enabled) return false;
    if (selected === 'openai') return false;
    if (!(selected === 'claude' ? CLAUDE_SELECTABLE_MODULES : CLAUDE_GATEWAY_MODULES).has(request.module)) return false;
    // An explicit provider other than Claude wins; images stay on the vision chain.
    if (request.provider && request.provider !== 'claude') return false;
    if (prepared.images?.length) return false;
    return true;
  }

  get model(): string {
    return this.claude.models.content;
  }

  async complete(request: AiGatewayRequest, prepared: PreparedAiRequest): Promise<AiCompletionResult> {
    const model = this.model;
    const started = Date.now();
    let message: Anthropic.Message;
    try {
      await this.content.assertWithinBudget(
        claudeCostUsd(model, {
          inputTokens: EST_INPUT_TOKENS,
          outputTokens: EST_OUTPUT_TOKENS,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
        }),
      );
      // SEO keeps its original 4,096 limit; long-form and product completion may ask for more.
      const maxTokens = request.module === 'seo' ? MAX_TOKENS : Math.max(MAX_TOKENS, prepared.maxTokens ?? 0);
      message = await this.claude.sdk().messages.create(toClaudeParams(model, prepared, maxTokens));
    } catch (err) {
      // Nothing was billed, but the admin must be able to see why Claude did not
      // answer (bad key, no credit, cap reached) in the AI request log.
      await this.repo
        .logCall({
          correlationId: randomUUID(),
          module: request.module,
          feature: request.feature,
          promptSlug: prepared.promptSlug ?? null,
          model,
          status: 'error',
          latencyMs: Date.now() - started,
          inputTokens: 0,
          outputTokens: 0,
          costUsd: 0,
          userId: request.userId,
          error: err instanceof Error ? err.message : String(err),
          metadata: { gatewayCorrelationId: prepared.correlationId, fellBackToChain: true },
        })
        .catch(() => undefined);
      throw err;
    }
    const usage = usageFromSdk(message.usage);
    const inputTokens = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
    const text = message.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('')
      .trim();

    const problem = unusableReason(message.stop_reason, text, prepared.responseFormat);
    if (problem) {
      await this.repo.logCall({
        correlationId: randomUUID(),
        module: request.module,
        feature: request.feature,
        promptSlug: prepared.promptSlug ?? null,
        model,
        status: message.stop_reason === 'refusal' ? 'refused' : 'error',
        inputTokens,
        outputTokens: usage.outputTokens,
        costUsd: claudeCostUsd(model, usage),
        userId: request.userId,
        error: problem,
        metadata: { gatewayCorrelationId: prepared.correlationId, stopReason: message.stop_reason },
      });
      throw new ClaudeGatewayError(problem);
    }

    this.logger.log(
      JSON.stringify({ msg: 'ai.claude_route', module: request.module, feature: request.feature, model }),
    );
    return {
      content: text,
      // The configured id, so the gateway prices the call from claude-pricing.ts.
      model,
      provider: 'claude',
      promptTokens: inputTokens,
      completionTokens: usage.outputTokens,
      totalTokens: inputTokens + usage.outputTokens,
    };
  }
}

/**
 * Why a billed reply cannot be used, or null when it can. Checked here, not in
 * the gateway, so the cost of an unusable reply is recorded against the cap.
 */
function unusableReason(stopReason: string | null, text: string, format: PreparedAiRequest['responseFormat']): string | null {
  if (stopReason === 'refusal' || stopReason === 'max_tokens' || !text) {
    return `Claude returned no usable text (stop_reason=${stopReason})`;
  }
  if (format === 'json') {
    try {
      parseAiJson(text);
    } catch (err) {
      return `Claude returned invalid JSON: ${err instanceof Error ? err.message.slice(0, 200) : String(err)}`;
    }
  }
  return null;
}

/** Gateway messages → Messages API params. System text goes to `system`. */
export function toClaudeParams(
  model: string,
  prepared: Pick<PreparedAiRequest, 'messages' | 'responseFormat'>,
  maxTokens = MAX_TOKENS,
): Anthropic.MessageCreateParamsNonStreaming {
  const systemParts = prepared.messages.filter((m) => m.role === 'system').map((m) => m.content.trim());
  if (prepared.responseFormat === 'json') {
    systemParts.push('Reply with one JSON object only: no markdown fences, no text before or after it.');
  }
  const turns = prepared.messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));
  if (!turns.length || turns[0]!.role !== 'user') {
    turns.unshift({ role: 'user', content: 'Follow the instructions above.' });
  }
  return {
    model,
    max_tokens: maxTokens,
    // No temperature/top_p: current Claude models reject sampling parameters.
    ...(systemParts.filter(Boolean).length ? { system: systemParts.filter(Boolean).join('\n\n') } : {}),
    messages: turns,
    output_config: { effort: 'medium' },
  };
}
