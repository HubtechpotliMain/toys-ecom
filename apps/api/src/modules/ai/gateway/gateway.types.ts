export type AiProviderCode =
  | 'openai'
  | 'gemini'
  | 'claude'
  | 'deepseek'
  | 'openrouter'
  | 'stub';

export type AiResponseFormat = 'json' | 'text';

export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** Inline image sent to a vision-capable model with the last user message. */
export interface AiImagePart {
  mimeType: string;
  /** base64 without the data: prefix */
  data: string;
}

export interface AiCompletionInput {
  messages: AiMessage[];
  images?: AiImagePart[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: AiResponseFormat;
  /** OpenAI reasoning effort for this call (per-task config); the adapter's default otherwise. */
  reasoningEffort?: string;
}

export interface AiCompletionResult {
  content: string;
  model: string;
  provider: AiProviderCode;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  raw?: unknown;
}

export interface AiGatewayRequest {
  /** Business module: product | seo | media | marketing | … */
  module: string;
  /** Feature key within module */
  feature: string;
  /** Prompt library slug, e.g. seo.product_meta */
  promptSlug?: string;
  /** Use a specific version (testing / draft) instead of production */
  promptVersionId?: string;
  /** Template variables for {{var}} interpolation */
  variables?: Record<string, string | number | boolean | null | undefined>;
  /** Optional raw messages — bypasses prompt library (discouraged) */
  messages?: AiMessage[];
  /** Images for vision tasks; sent only to the provider, never logged. */
  images?: AiImagePart[];
  provider?: AiProviderCode;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: AiResponseFormat;
  userId?: string;
  metadata?: Record<string, unknown>;
  /** When true, reject on injection heuristics */
  strictSecurity?: boolean;
  correlationId?: string;
  /** Skip Redis response cache (default true for non-production versions / tests) */
  skipCache?: boolean;
}

export interface AiGatewayResult {
  correlationId: string;
  content: string;
  parsed?: unknown;
  provider: AiProviderCode;
  model: string;
  promptSlug?: string;
  promptVersion?: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCost: number;
  latencyMs: number;
  logId?: string;
  cacheHit?: boolean;
}

export interface AiProviderAdapter {
  readonly code: AiProviderCode;
  isConfigured(): boolean;
  complete(input: AiCompletionInput): Promise<AiCompletionResult>;
  stream?(input: AiCompletionInput): AsyncIterable<string>;
}

export interface AiStreamEvent {
  type: 'chunk' | 'done' | 'error';
  content?: string;
  correlationId?: string;
  provider?: AiProviderCode;
  model?: string;
  error?: string;
}

export interface PreparedAiRequest {
  correlationId: string;
  messages: AiMessage[];
  images?: AiImagePart[];
  variables: Record<string, string>;
  promptSlug?: string;
  promptVersion?: number;
  promptTemplateId?: string;
  promptVersionId?: string;
  versionStatus?: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat: AiResponseFormat;
  preferredProvider?: AiProviderCode;
  model?: string;
  /** Set by the AI Settings routing for OpenAI (OPENAI_<TASK>_EFFORT). */
  reasoningEffort?: string;
  requestHash: string;
  useCache: boolean;
  injection: { flagged: boolean; matches: string[] };
}
