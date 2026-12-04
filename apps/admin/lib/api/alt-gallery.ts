import { apiClient } from '../api-client';
import type { AiProvider } from './ai-provider';
import { downloadWithAuth } from './transfer';

/** Admin client for /admin/ai/alt-gallery/* (bulk Claude gallery alt text). Returns payloads, not envelopes. */

export type AltStatus = 'missing' | 'weak' | 'good';
export type AltMode = 'only_missing_or_weak' | 'all';

export interface AltCatalogueFilters {
  altStatus?: AltStatus | 'any';
  status?: string;
  categoryId?: string;
  brandId?: string;
  search?: string;
}

export interface AltCatalogueItem {
  productId: string;
  name: string;
  slug: string;
  status: string;
  thumbnailUrl: string | null;
  images: number;
  missing: number;
  weak: number;
  altStatus: AltStatus;
  pendingDrafts: number;
  needsManual: number;
  lastRunAt: string | null;
}

export interface AltCataloguePage {
  total: number;
  page: number;
  pageSize: number;
  counts: Record<AltStatus, number>;
  items: AltCatalogueItem[];
}

export interface AltBudget {
  /** The provider AI Settings selects for alt text. */
  provider?: AiProvider;
  /** null: no spend cap for this provider. */
  capUsd: number | null;
  spentUsd: number;
  remainingUsd: number | null;
  usd: number;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  products: number;
}

export type AltSkipReason = 'job_running' | 'draft_waiting' | 'no_images' | 'alt_good' | 'not_found';

export interface AltPlan {
  mode: AltMode;
  provider?: AiProvider;
  model: string;
  effort: string;
  promptVersion: string;
  promptSource: 'library' | 'builtin';
  enabled: boolean;
  eligible: Array<{ productId: string; name: string; images: number; estimatedUsd: number }>;
  skipped: Array<{ productId: string; name: string; reason: AltSkipReason }>;
  skipCounts: Partial<Record<AltSkipReason, number>>;
  totals: { products: number; images: number; estimatedUsd: number; jobs: number };
  budget: AltBudget;
  fitsBudget: boolean;
  note: string;
}

export interface AltScope {
  productIds?: string[];
  filters?: AltCatalogueFilters;
  mode?: AltMode;
}

export interface AltRun {
  runId: string;
  status: string;
  error: string | null;
  jobs: Array<{ id: string; status: string; total: number; processed: number; failed: number }>;
  chunkCount: number;
  chunksDone: number;
  productsTotal: number;
  productsDone: number;
  productsFailed: number;
  imagesDrafted: number;
  needsManual: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  startedAt: string;
  finishedAt: string | null;
}

export interface AltReviewImage {
  draftId: string;
  status: 'draft' | 'needs_manual';
  kind: 'asset' | 'legacy';
  targetId: string;
  position: number;
  imageUrl: string;
  thumbUrl: string;
  currentAlt: string | null;
  newAlt: string;
  decorative: boolean;
  view: string;
  confidence: string;
  issues: string[];
  warnings: string[];
  note: string;
  usageCount: number;
  needsManualReason: string | null;
  highConfidence: boolean;
  createdAt: string;
  /** Which provider wrote the draft (null when unknown). */
  provider?: AiProvider | null;
  model?: string;
}

export interface AltReviewProduct {
  productId: string;
  name: string;
  slug: string;
  images: AltReviewImage[];
}

export interface AltReviewPage {
  page: number;
  pageSize: number;
  totalProducts: number;
  totals: { drafts: number; needsManual: number; highConfidence: number; withIssues: number };
  pageHighConfidenceDraftIds: string[];
  products: AltReviewProduct[];
}

export interface AltReviewFilters {
  page?: number;
  confidence?: 'high' | 'medium' | 'low';
  hasIssues?: boolean;
  needsManual?: boolean;
  search?: string;
  productId?: string;
}

export interface AltApproveManyResult {
  approved: number;
  approvedIds: string[];
  skipped: Array<{ draftId: string; reason: string }>;
}

export interface AltQualityGroup {
  issue: string;
  merchantCenterRisk: boolean;
  count: number;
  images: Array<{ productId: string; productName: string; productSlug: string; imageUrl: string; position: number; note: string }>;
}

export interface AltSpend extends AltBudget {
  model: string;
  effort: string;
  enabled: boolean;
  promptVersion: string;
  promptSource: 'library' | 'builtin';
  costPerProductUsd: number | null;
  runs: number;
}

export interface AltProductResult {
  productId: string;
  name: string;
  status: 'drafted' | 'skipped' | 'failed';
  skipReason?: string;
  drafted: number;
  needsManual: number;
  costUsd: number;
  error?: string;
  drafts: Array<{ targetId: string; draftId: string | null; alt: string; status: 'draft' | 'needs_manual'; reason?: string }>;
}

const BASE = '/ai/alt-gallery';
const LONG = { timeoutMs: 300_000 } as const;
const clean = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== false)) as Record<string, string | number | boolean>;

export const altGalleryApi = {
  catalogue: async (params: AltCatalogueFilters & { page?: number; pageSize?: number }) =>
    (await apiClient.get<AltCataloguePage>(`${BASE}/catalogue`, clean(params))).data as AltCataloguePage,
  plan: async (scope: AltScope) => (await apiClient.post<AltPlan>(`${BASE}/plan`, scope, LONG)).data as AltPlan,
  start: async (scope: AltScope) =>
    (await apiClient.post(`${BASE}/runs`, scope, LONG)).data as { runId: string; firstJobId: string; products: number; jobs: number; estimatedUsd: number },
  runs: async () => ((await apiClient.get<AltRun[]>(`${BASE}/runs`)).data ?? []) as AltRun[],
  cancelRun: async (runId: string) => (await apiClient.post(`${BASE}/runs/${runId}/cancel`, {})).data as { cancelledJobs: number },
  generateProduct: async (productId: string, opts: { mode?: AltMode } = {}) =>
    (await apiClient.post(`${BASE}/products/${productId}/generate`, opts, LONG)).data as AltProductResult,
  review: async (filters: AltReviewFilters) => (await apiClient.get<AltReviewPage>(`${BASE}/review`, clean(filters))).data as AltReviewPage,
  approve: async (draftId: string, body: { alt?: string; decorative?: boolean } = {}) => (await apiClient.post(`${BASE}/drafts/${draftId}/approve`, body)).data,
  approveMany: async (draftIds: string[], onlyHighConfidence = false) =>
    (await apiClient.post(`${BASE}/drafts/approve-many`, { draftIds, onlyHighConfidence }, LONG)).data as AltApproveManyResult,
  approveProduct: async (productId: string) => (await apiClient.post(`${BASE}/products/${productId}/approve`, {}, LONG)).data as AltApproveManyResult,
  reject: async (draftId: string, reason?: string) => (await apiClient.post(`${BASE}/drafts/${draftId}/reject`, reason ? { reason } : {})).data,
  quality: async () => ((await apiClient.get<AltQualityGroup[]>(`${BASE}/quality`)).data ?? []) as AltQualityGroup[],
  /** A plain link cannot carry the access token, so download with auth. */
  qualityCsv: async (): Promise<Blob> => (await downloadWithAuth(`/admin${BASE}/quality.csv`)).blob(),
  spend: async () => (await apiClient.get<AltSpend>(`${BASE}/spend`)).data as AltSpend,
  /** Copies the built-in prompt into the prompt library (as a draft) so it can be edited and versioned there. */
  installPrompt: async () => (await apiClient.post(`${BASE}/prompt/install`, {})).data,
};
