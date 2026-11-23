import { apiClient } from '../api-client';

/** Admin client for /admin/ai/claude/* (Claude content-pack drafts). */

export interface ClaudeBudget {
  capUsd: number;
  spentUsd: number;
  reservedUsd: number;
  remainingUsd: number;
  enabled: boolean;
  models: { content: string; vision: string; judge: string };
}

export interface ClaudeBatchPlan {
  model: string;
  products: number;
  estimatedUsd: number;
  perProductUsd: number;
  fitsBudget: boolean;
  note: string;
  budget: ClaudeBudget;
}

export interface ClaudeBatchJob {
  id: string;
  status: string;
  totalItems: number;
  processedItems: number;
  failedItems: number;
  createdAt: string;
  completedAt: string | null;
  metadata: { batchId?: string; model?: string; reservedUsd?: number };
  result: { draftsWritten?: number; costUsd?: number; productsWithFlags?: number; failures?: unknown[] } | null;
}

export interface ClaimIssue {
  kind: string;
  snippet: string;
  message: string;
}

export interface ReviewField {
  draftId: string;
  contentType: string;
  draft: string;
  live: unknown;
  model: string | null;
  issues: ClaimIssue[];
}

export interface ReviewItem {
  productId: string;
  name: string;
  slug: string;
  status: string;
  category: string | null;
  fields: ReviewField[];
  flagCount: number;
}

const LONG = { timeoutMs: 300_000 } as const;

export const claudeApi = {
  budget: () => apiClient.get<ClaudeBudget>('/ai/claude/budget'),
  generateOne: (data: { productId: string; model?: string; writeDrafts: boolean }) =>
    apiClient.post('/ai/claude/content-pack', data, LONG),
  planAll: (model?: string) => apiClient.post<ClaudeBatchPlan>('/ai/claude/batches/plan-all', { model }, LONG),
  submitAll: (model?: string) => apiClient.post('/ai/claude/batches/all', { model }, LONG),
  batches: () => apiClient.get<ClaudeBatchJob[]>('/ai/claude/batches'),
  refreshBatch: (jobId: string) => apiClient.post(`/ai/claude/batches/${jobId}/refresh`, {}, LONG),
  review: (params: { limit?: number; offset?: number }) =>
    apiClient.get<{ items: ReviewItem[] }>('/ai/claude/review', params),
  approve: (draftId: string, content?: string) =>
    apiClient.post(`/ai/claude/drafts/${draftId}/approve`, content === undefined ? {} : { content }),
  reject: (draftId: string, reason?: string) => apiClient.post(`/ai/claude/drafts/${draftId}/reject`, { reason }),
};
