import { Injectable } from '@nestjs/common';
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

@Injectable()
export class GeminiProviderAdapter implements AiProviderAdapter {
  readonly code = 'gemini' as const;
  private client: GoogleGenAI | null = null;

  constructor(private readonly config: AppConfigService) {
    const key = this.config.ai.geminiApiKey;
    this.client = key ? new GoogleGenAI({ apiKey: key }) : null;
  }

  isConfigured() {
    return Boolean(this.client);
  }

  private resolveInput(input: AiCompletionInput): AiCompletionInput {
    const model = resolveModelForProvider('gemini', input.model, {
      openai: this.config.ai.openaiModel,
      gemini: this.config.ai.geminiModel,
    });
    return { ...input, model };
  }

  async complete(input: AiCompletionInput): Promise<AiCompletionResult> {
    if (!this.client) throw new Error('Gemini is not configured');

    const normalized = this.resolveInput(input);
    const params = buildGeminiGenerateParams(normalized, this.config.ai.geminiModel);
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

  async *stream(input: AiCompletionInput): AsyncIterable<string> {
    if (!this.client) throw new Error('Gemini is not configured');

    const normalized = this.resolveInput(input);
    const params = buildGeminiGenerateParams(normalized, this.config.ai.geminiModel);
    const stream = await this.client.models.generateContentStream(params);

    for await (const chunk of stream) {
      const text = chunk.text;
      if (text) yield text;
    }
  }
}
