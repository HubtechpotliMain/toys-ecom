import type Anthropic from '@anthropic-ai/sdk';
import type { AiProvider, AiTask } from '../provider-selection/provider-selection.types';
import type { ReasoningEffort } from '../../../config/openai-tasks';

export type { AiProvider, AiTask };

/** One piece of the user turn, in provider-neutral form. */
export type StructuredPart =
  | { type: 'text'; text: string }
  | { type: 'image'; url: string }
  | { type: 'image'; data: string; mimeType: string };

/**
 * One structured-output call. Engines build the Claude request with their
 * existing builders (so Claude is byte-for-byte unchanged) and derive the
 * neutral fields from it with fromClaudeParams() for OpenAI.
 */
export interface StructuredRequest {
  task: AiTask;
  system: string;
  content: string | StructuredPart[];
  /** JSON schema for structured output (all fields required, additionalProperties false). */
  jsonSchema?: Record<string, unknown>;
  schemaName: string;
  maxTokens: number;
  /** The exact Claude params, sent unchanged when Claude is the provider. */
  claude?: Anthropic.MessageCreateParamsNonStreaming;
  /** OpenAI image detail; defaults to OPENAI_VISION_DETAIL. */
  imageDetail?: 'low' | 'high' | 'auto' | 'original';
  /** OpenAI model/effort override (defaults come from the task). */
  openaiModel?: string;
  openaiEffort?: ReasoningEffort;
}

export type StopKind = 'end' | 'max_tokens' | 'refusal' | 'other';

export interface StructuredUsage {
  /** All input tokens, cached and cache-write included. */
  inputTokens: number;
  cachedInputTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
}

export interface StructuredResult {
  provider: AiProvider;
  model: string;
  text: string;
  stop: StopKind;
  rawStopReason: string | null;
  usage: StructuredUsage;
  costUsd: number;
  latencyMs: number;
  /** OpenAI only: the strict json_schema was refused and json_object was used. */
  structuredFallback?: boolean;
}

export interface StructuredAiClient {
  readonly provider: AiProvider;
  /** The model this client would use for a task. */
  modelFor(req: Pick<StructuredRequest, 'task' | 'openaiModel' | 'claude'>): string;
  generate(req: StructuredRequest): Promise<StructuredResult>;
}

/**
 * The result in the `{content, stop_reason}` shape the existing parsers read,
 * so parseContentPack / parseGalleryMessage / the alt-text parser run on either
 * provider's output unchanged.
 */
export function asMessageLike(r: Pick<StructuredResult, 'text' | 'stop'>): Pick<Anthropic.Message, 'content' | 'stop_reason'> {
  const stop_reason = r.stop === 'refusal' ? 'refusal' : r.stop === 'max_tokens' ? 'max_tokens' : 'end_turn';
  return { content: [{ type: 'text', text: r.text, citations: null }] as Anthropic.Message['content'], stop_reason };
}

/** Neutral system text and user content from Claude params (one user turn). */
export function fromClaudeParams(params: Anthropic.MessageCreateParamsNonStreaming): Pick<StructuredRequest, 'system' | 'content' | 'maxTokens' | 'jsonSchema' | 'claude'> {
  const system =
    typeof params.system === 'string'
      ? params.system
      : (params.system ?? []).map((b) => b.text).join('\n\n');
  const user = params.messages.find((m) => m.role === 'user');
  const raw = user?.content ?? '';
  const content: string | StructuredPart[] =
    typeof raw === 'string'
      ? raw
      : raw.flatMap((b): StructuredPart[] => {
          if (b.type === 'text') return [{ type: 'text', text: b.text }];
          if (b.type === 'image') {
            const src = b.source;
            if (src.type === 'url') return [{ type: 'image', url: src.url }];
            if (src.type === 'base64') return [{ type: 'image', data: src.data, mimeType: src.media_type }];
          }
          return [];
        });
  const format = (params.output_config as { format?: { type?: string; schema?: Record<string, unknown> } } | undefined)?.format;
  return {
    system,
    content,
    maxTokens: params.max_tokens,
    jsonSchema: format?.type === 'json_schema' ? format.schema : undefined,
    claude: params,
  };
}
