import { Injectable } from '@nestjs/common';
import OpenAI from 'openai';
import { AppConfigService } from '../../../config/config.service';
import type {
  AiCompletionInput,
  AiCompletionResult,
  AiProviderAdapter,
} from '../gateway/gateway.types';
import { resolveModelForProvider } from './model-compat';
import { effortFor, type ReasoningEffort } from '../../../config/openai-tasks';

/** Older chat families accept a custom temperature; newer (gpt-5+/gpt-6.x/o-series) models reject anything but the default. */
const LEGACY_TEMPERATURE_RE = /^(gpt-3|gpt-4)/i;

/**
 * Request parameters shared by complete() and stream(). Verified against the
 * live API for gpt-6.1-terra: `max_tokens` and a non-default `temperature` are
 * both rejected with 400, so they are only sent where the model accepts them.
 */
export function buildOpenAiParams(input: AiCompletionInput, model: string, reasoningEffort = 'none') {
  const legacy = LEGACY_TEMPERATURE_RE.test(model);
  return {
    model,
    ...(legacy ? { temperature: input.temperature ?? 0.4 } : {}),
    // Reasoning models spend completion tokens on hidden reasoning: with the default effort,
    // a 400-token cap was fully consumed and the JSON came back empty (live test). SEO/alt-text
    // tasks are extraction/rewriting, so 'none' is the right default (69 tokens vs 293 at 'low').
    ...(legacy ? {} : { reasoning_effort: reasoningEffort as never }),
    ...(input.maxTokens ? { max_completion_tokens: input.maxTokens } : {}),
    ...(input.responseFormat === 'json'
      ? { response_format: { type: 'json_object' as const } }
      : {}),
  };
}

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

  /** Attach images (vision) to the last user message as image_url data URLs. */
  private toOpenAiMessages(input: AiCompletionInput): OpenAI.Chat.ChatCompletionMessageParam[] {
    if (!input.images?.length) return input.messages;
    const lastUserIdx = input.messages.map((m) => m.role).lastIndexOf('user');
    return input.messages.map((m, i) =>
      i === lastUserIdx
        ? {
            role: 'user' as const,
            content: [
              { type: 'text' as const, text: m.content },
              ...input.images!.map((img) => ({
                type: 'image_url' as const,
                image_url: { url: `data:${img.mimeType};base64,${img.data}`, detail: 'low' as const },
              })),
            ],
          }
        : m,
    );
  }

  async complete(input: AiCompletionInput): Promise<AiCompletionResult> {
    if (!this.client) throw new Error('OpenAI is not configured');
    const model = this.modelFor(input);
    const res = await this.client.chat.completions.create({
      ...buildOpenAiParams(input, model, effortFor(model, (input.reasoningEffort ?? this.config.ai.openaiReasoningEffort) as ReasoningEffort)),
      messages: this.toOpenAiMessages(input),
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
      ...buildOpenAiParams(input, model, effortFor(model, (input.reasoningEffort ?? this.config.ai.openaiReasoningEffort) as ReasoningEffort)),
      messages: this.toOpenAiMessages(input),
      stream: true,
    });

    for await (const chunk of res) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) yield delta;
    }
  }
}
