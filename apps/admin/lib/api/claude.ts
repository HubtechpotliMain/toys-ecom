import { apiClient } from '../api-client';
import type { AiProvider } from './ai-provider';

/** Admin client for /admin/ai/claude/* (AI content-pack drafts, written by Claude or OpenAI). */

export interface ClaudeBudget {
  /** The provider AI Settings selects for this work. */
  provider?: AiProvider;
  /** null: no spend cap for this provider. */
  capUsd: number | null;
  spentUsd: number;
  reservedUsd: number;
  remainingUsd: number | null;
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
  metadata: { batchId?: string; model?: string; reservedUsd?: number; provider?: AiProvider };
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
  /** Which provider wrote the draft (null when unknown). */
  provider?: AiProvider | null;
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
  generateOne: (data: { productId: string; model?: string; writeDrafts: boolean; staffNotes?: string }) =>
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

/** Admin client for /admin/ai/claude/alt-text/* (image alt-text drafts). Returns the payload, not the envelope. */

export interface AltReviewItem {
  draftId: string;
  assetId: string;
  imageUrl: string;
  currentAlt: string | null;
  productId: string;
  productName: string;
  alt: string;
  role: string;
  confidence: 'high' | 'medium' | 'low';
  matchesProduct: boolean;
  issue: string | null;
  flags: string[];
  clean: boolean;
  model?: string;
  provider?: AiProvider | null;
}

export interface AltBacklog {
  images: number;
  products: number;
  draftsWaiting: number;
}

export interface AltPlan {
  model: string;
  products: number;
  images: number;
  requests: number;
  estimatedUsd: number;
  perImageUsd: number;
  fitsBudget: boolean;
  budget: ClaudeBudget;
}

export interface AltCounts {
  waiting: number;
  clean: number;
  flagged: number;
  approved: number;
  rejected: number;
}

export interface AltApprovedItem {
  draftId: string;
  assetId: string;
  imageUrl: string;
  alt: string;
  approvedAt: string | null;
}

export interface AltBatchRow {
  id: string;
  status: string;
  total_items: number;
  processed_items: number;
  failed_items: number;
  created_at: string;
  completed_at: string | null;
  result?: { draftsWritten?: number; flagged?: number; costUsd?: number; failures?: unknown[] } | null;
}

const ALT = '/ai/claude/alt-text';

export const altTextApi = {
  plan: async (scope: { limit?: number }) => (await apiClient.post<AltPlan>(`${ALT}/plan`, scope, LONG)).data as AltPlan,
  sample: async (data: { limit?: number; writeDrafts: boolean }) =>
    (await apiClient.post(`${ALT}/sample`, data, LONG)).data as {
      products: number;
      images: number;
      flagged: number;
      draftsWritten: number;
      costUsd: number;
      perImageUsd: number;
    },
  submitBatch: async (scope: { limit?: number }) =>
    (await apiClient.post(`${ALT}/batches`, scope, LONG)).data as { jobId: string; images: number; products: number; reservedUsd: number },
  batches: async () => ((await apiClient.get<AltBatchRow[]>(`${ALT}/batches`)).data ?? []) as AltBatchRow[],
  collect: async () => (await apiClient.post(`${ALT}/collect`, {}, LONG)).data as { checked: number; collected: number },
  review: async (params: { limit?: number; offset?: number; flagged?: boolean }) =>
    (await apiClient.get<{ backlog: AltBacklog; counts: AltCounts; items: AltReviewItem[] }>(`${ALT}/review`, params)).data as {
      backlog: AltBacklog;
      counts: AltCounts;
      items: AltReviewItem[];
    },
  approveAllClean: async () =>
    (await apiClient.post(`${ALT}/drafts/approve-all-clean`, {}, LONG)).data as {
      approved: number;
      failed: Array<{ draftId: string; reason: string }>;
      remainingClean: number;
      counts: AltCounts;
    },
  approved: async () => ((await apiClient.get<AltApprovedItem[]>(`${ALT}/approved`, { limit: 30 })).data ?? []) as AltApprovedItem[],
  approve: async (draftId: string, content?: string) =>
    (await apiClient.post(`${ALT}/drafts/${draftId}/approve`, content === undefined ? {} : { content })).data,
  approveClean: async (draftIds: string[]) =>
    (await apiClient.post(`${ALT}/drafts/approve-clean`, { draftIds })).data as {
      approved: number;
      skipped: Array<{ draftId: string; reason: string }>;
    },
  reject: async (draftId: string) => (await apiClient.post(`${ALT}/drafts/${draftId}/reject`, {})).data,
  rollback: async (draftId: string) => (await apiClient.post(`${ALT}/drafts/${draftId}/rollback`, {})).data,
};
