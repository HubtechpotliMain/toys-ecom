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
    // Google GenAI often embeds JSON in message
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

  private primaryModel(requested?: string) {
    return resolveModelForProvider('gemini', requested, {
      openai: this.config.ai.openaiModel,
      gemini: this.config.ai.geminiModel,
    });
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

    const content = res.text ?? '';
    const usage = (res as { usageMetadata?: GeminiUsageMetadata }).usageMetadata;
    const promptTokens = usage?.promptTokenCount ?? 0;
    const completionTokens = usage?.candidatesTokenCount ?? 0;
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

    const primary = this.primaryModel(input.model);
    const fallback = this.config.ai.geminiFallbackModel;

    try {
      return await this.generateOnce(input, primary);
    } catch (err) {
      const unavailable = isModelUnavailableError(err);
      this.logger.error(
        JSON.stringify({
          msg: 'gemini.complete.failed',
          provider: 'gemini',
          model: primary,
          fallbackModel: fallback,
          retry: unavailable && fallback && fallback !== primary,
          error: formatGeminiError(err, primary),
        }),
      );

      if (unavailable && fallback && fallback !== primary) {
        this.logger.warn(
          `Gemini primary model unavailable (${primary}); retrying once with fallback ${fallback}`,
        );
        try {
          const result = await this.generateOnce(input, fallback);
          this.logger.log(
            JSON.stringify({
              msg: 'gemini.complete.fallback_ok',
              provider: 'gemini',
              model: fallback,
              primaryFailed: primary,
            }),
          );
          return result;
        } catch (fallbackErr) {
          this.logger.error(
            JSON.stringify({
              msg: 'gemini.complete.fallback_failed',
              provider: 'gemini',
              model: fallback,
              error: formatGeminiError(fallbackErr, fallback),
              retry: false,
            }),
          );
          throw new Error(formatGeminiError(fallbackErr, fallback));
        }
      }

      throw new Error(formatGeminiError(err, primary));
    }
  }

  async *stream(input: AiCompletionInput): AsyncIterable<string> {
    if (!this.client) throw new Error('Gemini is not configured');

    const primary = this.primaryModel(input.model);
    const fallback = this.config.ai.geminiFallbackModel;
    const models = primary === fallback ? [primary] : [primary, fallback];

    let lastError: unknown;
    for (const model of models) {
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
        if (!isModelUnavailableError(err) || model === fallback) break;
        this.logger.warn(
          `Gemini stream model unavailable (${model}); retrying with ${fallback}`,
        );
      }
    }

    throw new Error(formatGeminiError(lastError, primary));
  }
}
