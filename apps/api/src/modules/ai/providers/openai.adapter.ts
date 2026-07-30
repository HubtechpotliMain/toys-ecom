import { Injectable } from '@nestjs/common';
import OpenAI from 'openai';
import { AppConfigService } from '../../../config/config.service';
import type {
  AiCompletionInput,
  AiCompletionResult,
  AiProviderAdapter,
} from '../gateway/gateway.types';
import { resolveModelForProvider } from './model-compat';

@Injectable()
export class OpenAiProviderAdapter implements AiProviderAdapter {
  readonly code = 'openai' as const;
  private client: OpenAI | null = null;

  constructor(private readonly config: AppConfigService) {
    const key = this.config.ai.openaiApiKey;
    this.client = key ? new OpenAI({ apiKey: key, timeout: 60_000 }) : null;
  }

  isConfigured() {
    return Boolean(this.client);
  }

  private modelFor(input: AiCompletionInput) {
    return resolveModelForProvider('openai', input.model, {
      openai: this.config.ai.openaiModel,
      gemini: this.config.ai.geminiModel,
    });
  }

  async complete(input: AiCompletionInput): Promise<AiCompletionResult> {
    if (!this.client) throw new Error('OpenAI is not configured');
    const model = this.modelFor(input);
    const res = await this.client.chat.completions.create({
      model,
      messages: input.messages,
      temperature: input.temperature ?? 0.4,
      max_tokens: input.maxTokens,
      ...(input.responseFormat === 'json'
        ? { response_format: { type: 'json_object' as const } }
        : {}),
    });

    const content = res.choices[0]?.message?.content ?? '';
    return {
      content,
      model: res.model ?? model,
      provider: 'openai',
      promptTokens: res.usage?.prompt_tokens ?? 0,
      completionTokens: res.usage?.completion_tokens ?? 0,
      totalTokens: res.usage?.total_tokens ?? 0,
      raw: res,
    };
  }

  async *stream(input: AiCompletionInput): AsyncIterable<string> {
    if (!this.client) throw new Error('OpenAI is not configured');
    const model = this.modelFor(input);
    const res = await this.client.chat.completions.create({
      model,
      messages: input.messages,
      temperature: input.temperature ?? 0.4,
      max_tokens: input.maxTokens,
      stream: true,
      ...(input.responseFormat === 'json'
        ? { response_format: { type: 'json_object' as const } }
        : {}),
    });

    for await (const chunk of res) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) yield delta;
    }
  }
}
