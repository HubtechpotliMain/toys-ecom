export type AiJobType =
  | 'gateway_complete'
  | 'bulk_prompt'
  | 'bulk_seo_product_meta'
  | 'product_complete'
  /** Claude gallery alt text, 25 products per job (claude/alt-gallery/alt-bulk.runner.ts). */
  | 'bulk_image_alt'
  /** Queued OpenAI content-pack / alt-text "batch" (structured/ai-sync-batch.runner.ts). */
  | 'ai_sync_batch';

export type AiJobStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'dead_letter'
  /** Bulk alt text stopped at ALT_AI_BUDGET_USD or the overall Claude cap. */
  | 'budget_reached';

export interface AiJobItem {
  key: string;
  variables: Record<string, string>;
}

export interface AiJobPayload extends Record<string, unknown> {
  jobId: string;
  jobType: AiJobType;
  module: string;
  feature: string;
  promptSlug?: string;
  promptVersionId?: string;
  variables?: Record<string, string>;
  items?: AiJobItem[];
  userId?: string;
  metadata?: Record<string, unknown>;
}

export interface CreateAiJobInput {
  jobType: AiJobType;
  module: string;
  feature: string;
  promptSlug?: string;
  promptVersionId?: string;
  variables?: Record<string, string>;
  items?: AiJobItem[];
  priority?: number;
  maxAttempts?: number;
  scheduledAt?: Date;
  metadata?: Record<string, unknown>;
  userId?: string;
}
