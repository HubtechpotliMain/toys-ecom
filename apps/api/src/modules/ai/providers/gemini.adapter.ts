import { Injectable, Logger } from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';
import { AppConfigService } from '../../../config/config.service';
import type {
  AiCompletionInput,
  AiCompletionResult,
  AiProviderAdapter,
} from '../gateway/gateway.types';
import { buildGeminiGenerateParams } from './gemini.mapper';
import { resolveModelForProvider } from './model-compat';

type GeminiUsageMetadata = {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
};

function isModelUnavailableError(err: unknown): boolean {
  const raw =
    err instanceof Error
      ? `${err.message} ${err.name} ${(err as { status?: string }).status ?? ''} ${JSON.stringify((err as { error?: unknown }).error ?? {})}`
      : String(err);
  const lower = raw.toLowerCase();
  return (
    lower.includes('not_found') ||
    lower.includes('not found') ||
    lower.includes('model_not_found') ||
    lower.includes('no longer available') ||
    lower.includes('"code":404') ||
    lower.includes('status":404') ||
    /\b404\b/.test(raw)
  );
}

function formatGeminiError(err: unknown, model: string): string {
  if (err instanceof Error) {
    const match = err.message.match(/\{[\s\S]*"message"\s*:\s*"([^"]+)"/);
    if (match?.[1]) return `${match[1]} (model=${model})`;
    return `${err.message} (model=${model})`;
  }
  return `Gemini request failed (model=${model})`;
}

@Injectable()
export class GeminiProviderAdapter implements AiProviderAdapter {
  readonly code = 'gemini' as const;
  private readonly logger = new Logger(GeminiProviderAdapter.name);
  private client: GoogleGenAI | null = null;

  constructor(private readonly config: AppConfigService) {
    const key = this.config.ai.geminiApiKey;
    this.client = key ? new GoogleGenAI({ apiKey: key }) : null;
  }

  isConfigured() {
    return Boolean(this.client);
  }

  /** Candidate chain: requested → alternate tier → lite fallback. */
  private modelChain(requested?: string): string[] {
    const fast = this.config.ai.geminiFastModel;
    const smart = this.config.ai.geminiSmartModel;
    const lite = this.config.ai.geminiFallbackModel;
    const primary = resolveModelForProvider('gemini', requested, {
      openai: this.config.ai.openaiModel,
      gemini: requested?.startsWith('gemini-') ? requested : smart,
    });

    const chain = [primary];
    const alternate = primary === fast ? smart : fast;
    if (alternate && !chain.includes(alternate)) chain.push(alternate);
    if (lite && !chain.includes(lite)) chain.push(lite);
    return chain;
  }

  private async generateOnce(
    input: AiCompletionInput,
    model: string,
  ): Promise<AiCompletionResult> {
    if (!this.client) throw new Error('Gemini is not configured');

    const params = buildGeminiGenerateParams({ ...input, model }, model);
    const res = await Promise.race([
      this.client.models.generateContent(params),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini request timed out after 60s')), 60_000),
      ),
    ]);

    const candidates = (
      res as {
        candidates?: Array<{
          finishReason?: string;
          content?: { parts?: Array<{ text?: string; thought?: boolean }> };
        }>;
      }
    ).candidates;
    const finishReason = candidates?.[0]?.finishReason;
    // Skip thought parts — joining them corrupts JSON and burns the visible answer.
    const fromParts = candidates
      ?.flatMap((c) => c.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? '')
      .join('')
      .trim();
    const content = (res.text ?? fromParts ?? '').trim();
    if (!content) {
      throw new Error(
        `Gemini returned empty content (model=${params.model}${finishReason ? `, finish=${finishReason}` : ''}). Try again or raise max tokens / disable thinking.`,
      );
    }
    if (finishReason === 'MAX_TOKENS') {
      this.logger.warn(
        JSON.stringify({
          msg: 'gemini.complete.max_tokens',
          model: params.model,
          contentPreview: content.slice(0, 160),
          maxOutputTokens: params.config.maxOutputTokens,
        }),
      );
    }
    const usage = (res as { usageMetadata?: GeminiUsageMetadata }).usageMetadata;
    const promptTokens = usage?.promptTokenCount ?? 0;
    // Thinking tokens are billed as output but reported separately.
    const completionTokens =
      (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0);
    const totalTokens = usage?.totalTokenCount ?? promptTokens + completionTokens;

    return {
      content,
      model: params.model,
      provider: 'gemini',
      promptTokens,
      completionTokens,
      totalTokens,
      raw: res,
    };
  }

  async complete(input: AiCompletionInput): Promise<AiCompletionResult> {
    if (!this.client) throw new Error('Gemini is not configured');

    const chain = this.modelChain(input.model);
    let lastError: unknown;

    for (let i = 0; i < chain.length; i++) {
      const model = chain[i]!;
      try {
        const result = await this.generateOnce(input, model);
        if (i > 0) {
          this.logger.log(
            JSON.stringify({
              msg: 'gemini.complete.fallback_ok',
              provider: 'gemini',
              model,
              attempted: chain.slice(0, i),
            }),
          );
        }
        return result;
      } catch (err) {
        lastError = err;
        const unavailable = isModelUnavailableError(err);
        this.logger.error(
          JSON.stringify({
            msg: 'gemini.complete.failed',
            provider: 'gemini',
            model,
            error: formatGeminiError(err, model),
            retry: unavailable && i < chain.length - 1,
          }),
        );
        if (!unavailable || i === chain.length - 1) {
          throw new Error(formatGeminiError(err, model));
        }
        this.logger.warn(
          `Gemini model unavailable (${model}); retrying with ${chain[i + 1]}`,
        );
      }
    }

    throw new Error(formatGeminiError(lastError, chain[0] ?? 'unknown'));
  }

  async *stream(input: AiCompletionInput): AsyncIterable<string> {
    if (!this.client) throw new Error('Gemini is not configured');

    const chain = this.modelChain(input.model);
    let lastError: unknown;

    for (let i = 0; i < chain.length; i++) {
      const model = chain[i]!;
      try {
        const params = buildGeminiGenerateParams({ ...input, model }, model);
        const stream = await this.client.models.generateContentStream(params);
        for await (const chunk of stream) {
          const text = chunk.text;
          if (text) yield text;
        }
        return;
      } catch (err) {
        lastError = err;
        if (!isModelUnavailableError(err) || i === chain.length - 1) break;
        this.logger.warn(
          `Gemini stream model unavailable (${model}); retrying with ${chain[i + 1]}`,
        );
      }
    }

    throw new Error(formatGeminiError(lastError, chain[0] ?? 'unknown'));
  }
}
