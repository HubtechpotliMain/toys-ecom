export type AiJobType =
  | 'gateway_complete'
  | 'bulk_prompt'
  | 'bulk_seo_product_meta'
  | 'product_complete';

export type AiJobStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'dead_letter';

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
