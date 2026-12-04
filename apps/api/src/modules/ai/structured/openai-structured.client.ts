import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import OpenAI from 'openai';
import { AppConfigService } from '../../../config/config.service';
import { effortFor, isLegacyOpenAiChatModel, type OpenAiTask } from '../../../config/openai-tasks';
import { openAiCostUsd } from '../cost/openai-pricing';
import { fetchImageForVision } from '../services/image-fetch';
import type { AiTask, StopKind, StructuredAiClient, StructuredPart, StructuredRequest, StructuredResult } from './structured-ai.types';
import { toOpenAiStrictSchema } from './openai-schema';

/** Admin task → OpenAI task config (OPENAI_<TASK>_MODEL / _EFFORT). */
const TASK_CONFIG: Record<AiTask, OpenAiTask> = {
  alt_text: 'alt_text',
  seo: 'seo',
  content_pack: 'content',
  longform: 'longform',
  product_complete: 'default',
};

type ChatParams = OpenAI.Chat.ChatCompletionCreateParamsNonStreaming;

/**
 * OpenAI side of the structured interface (Chat Completions).
 *
 * - Structured Outputs with `strict: true` from the same JSON schema Claude
 *   gets; if the model or schema is refused (400), the call is repeated once
 *   in json_object mode with the schema in the instructions. The caller
 *   re-validates with zod either way.
 * - Images go as image_url: the public URL first; if OpenAI cannot download
 *   it, once more as base64 data URLs fetched by image-fetch.ts.
 * - Model and reasoning effort come from the task (OPENAI_ALT_MODEL…), and a
 *   claude- model id is never sent here.
 */
@Injectable()
export class OpenAiStructuredClient implements StructuredAiClient {
  readonly provider = 'openai' as const;
  private readonly logger = new Logger(OpenAiStructuredClient.name);
  private client: OpenAI | null = null;
  /** Models that refused strict json_schema in this process. */
  private readonly noStrict = new Set<string>();

  /** Replaceable in tests. */
  fetchImage: (url: string) => Promise<{ mimeType: string; data: string }> = fetchImageForVision;

  constructor(private readonly config: AppConfigService) {}

  get configured(): boolean {
    return this.config.ai.enabled && Boolean(this.config.ai.openaiApiKey);
  }

  sdk(): OpenAI {
    if (!this.configured) {
      throw new ServiceUnavailableException('OpenAI is not configured. Set OPENAI_API_KEY on the API and worker services.');
    }
    // The key is read from config and never logged or returned.
    this.client ??= new OpenAI({ apiKey: this.config.ai.openaiApiKey, timeout: 180_000, maxRetries: 2 });
    return this.client;
  }

  /** For tests: inject a mocked SDK. */
  useSdk(client: OpenAI) {
    this.client = client;
  }

  modelFor(req: Pick<StructuredRequest, 'task' | 'openaiModel'>): string {
    const override = req.openaiModel?.trim();
    if (override && !/^claude/i.test(override)) return override;
    return this.config.ai.openaiTasks.tasks[TASK_CONFIG[req.task]].model;
  }

  effortFor(req: Pick<StructuredRequest, 'task' | 'openaiEffort'>, model: string) {
    return effortFor(model, req.openaiEffort ?? this.config.ai.openaiTasks.tasks[TASK_CONFIG[req.task]].effort);
  }

  /** The Chat Completions params for a request (exported for tests). */
  buildParams(req: StructuredRequest, opts: { strict: boolean; inlineImages?: Map<string, string> }): ChatParams {
    const model = this.modelFor(req);
    const detail = req.imageDetail ?? this.config.ai.openaiVisionDetail;
    const content =
      typeof req.content === 'string'
        ? req.content
        : req.content.map((p) => toOpenAiPart(p, detail, opts.inlineImages));
    let system = req.system;
    let response_format: ChatParams['response_format'];
    if (req.jsonSchema && opts.strict) {
      response_format = {
        type: 'json_schema',
        json_schema: { name: req.schemaName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64), strict: true, schema: toOpenAiStrictSchema(req.jsonSchema) },
      };
    } else {
      response_format = { type: 'json_object' };
      system += req.jsonSchema
        ? `\n\nReply with one JSON object only (no markdown fences) matching this JSON schema:\n${JSON.stringify(req.jsonSchema)}`
        : '\n\nReply with one JSON object only: no markdown fences, no text before or after it.';
    }
    const legacy = isLegacyOpenAiChatModel(model);
    return {
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: content as OpenAI.Chat.ChatCompletionUserMessageParam['content'] },
      ],
      max_completion_tokens: req.maxTokens,
      ...(legacy ? {} : { reasoning_effort: this.effortFor(req, model) as never }),
      response_format,
    };
  }

  async generate(req: StructuredRequest): Promise<StructuredResult> {
    const model = this.modelFor(req);
    if (/^claude/i.test(model)) throw new Error(`Refusing to send Claude model "${model}" to OpenAI`);
    const sdk = this.sdk();
    const started = Date.now();
    let strict = Boolean(req.jsonSchema) && !this.noStrict.has(model);
    let inlineImages: Map<string, string> | undefined;
    let structuredFallback = false;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await sdk.chat.completions.create(this.buildParams(req, { strict, inlineImages }));
        return openAiResult(res, model, Date.now() - started, structuredFallback);
      } catch (err) {
        const status = (err as { status?: number }).status;
        const msg = err instanceof Error ? err.message : String(err);
        if (status !== 400) throw err;
        if (!inlineImages && hasUrlImages(req) && /download|image_url|fetch|retriev|invalid_image/i.test(msg)) {
          inlineImages = await this.inline(req);
          continue;
        }
        if (strict && /response_format|json_schema|schema|strict/i.test(msg)) {
          this.logger.warn(`OpenAI ${model} refused strict json_schema; using json_object: ${msg.slice(0, 200)}`);
          this.noStrict.add(model);
          strict = false;
          structuredFallback = true;
          continue;
        }
        throw err;
      }
    }
    throw new Error('OpenAI call failed after fallbacks');
  }

  /** Download every URL image once so it can be sent as a data URL. */
  private async inline(req: StructuredRequest): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    for (const p of typeof req.content === 'string' ? [] : req.content) {
      if (p.type === 'image' && 'url' in p && !out.has(p.url)) {
        const img = await this.fetchImage(p.url);
        out.set(p.url, `data:${img.mimeType};base64,${img.data}`);
      }
    }
    return out;
  }
}

function hasUrlImages(req: StructuredRequest): boolean {
  return typeof req.content !== 'string' && req.content.some((p) => p.type === 'image' && 'url' in p);
}

function toOpenAiPart(p: StructuredPart, detail: string, inline?: Map<string, string>): OpenAI.Chat.ChatCompletionContentPart {
  if (p.type === 'text') return { type: 'text', text: p.text };
  const url = 'url' in p ? (inline?.get(p.url) ?? p.url) : `data:${p.mimeType};base64,${p.data}`;
  return { type: 'image_url', image_url: { url, detail: detail as 'low' | 'high' | 'auto' } };
}

export function openAiResult(res: OpenAI.Chat.ChatCompletion, model: string, latencyMs: number, structuredFallback = false): StructuredResult {
  const choice = res.choices[0];
  const message = choice?.message;
  const refused = Boolean(message?.refusal);
  const finish = choice?.finish_reason ?? null;
  const stop: StopKind = refused || finish === 'content_filter' ? 'refusal' : finish === 'length' ? 'max_tokens' : finish === 'stop' ? 'end' : 'other';
  const inputTokens = res.usage?.prompt_tokens ?? 0;
  const cachedInputTokens = res.usage?.prompt_tokens_details?.cached_tokens ?? 0;
  const outputTokens = res.usage?.completion_tokens ?? 0;
  const billedModel = res.model || model;
  return {
    provider: 'openai',
    model: billedModel,
    text: message?.content ?? '',
    stop,
    rawStopReason: refused ? 'refusal' : finish,
    usage: { inputTokens, cachedInputTokens, cacheWriteTokens: 0, outputTokens },
    costUsd: openAiCostUsd(billedModel, { inputTokens, cachedInputTokens, outputTokens }),
    latencyMs,
    ...(structuredFallback ? { structuredFallback } : {}),
  };
}
