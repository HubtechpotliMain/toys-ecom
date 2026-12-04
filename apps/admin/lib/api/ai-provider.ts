import { apiClient } from '../api-client';

/**
 * Admin client for /admin/ai/provider-selection (AI Settings). Mirrors
 * apps/api/src/modules/ai/provider-selection/provider-selection.controller.ts.
 * API keys never pass through here: the API only says whether each is set.
 */

export const AI_PROVIDERS = ['claude', 'openai'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const AI_TASKS = ['seo', 'alt_text', 'content_pack', 'product_complete', 'longform'] as const;
export type AiTask = (typeof AI_TASKS)[number];
export type TaskOverride = 'default' | AiProvider;

export const PROVIDER_LABEL: Record<AiProvider, string> = { claude: 'Claude', openai: 'OpenAI' };

export const TASK_LABEL: Record<AiTask, { title: string; detail: string }> = {
  seo: { title: 'SEO metadata', detail: 'Meta titles, descriptions and keywords (AI SEO, bulk SEO, gateway SEO prompts)' },
  alt_text: { title: 'Image alt text', detail: 'Single-image and whole-gallery alt text, Media Library "AI suggest"' },
  content_pack: { title: 'Content pack', detail: 'Description, bullets and FAQ drafts, auto-drafts for new products' },
  product_complete: { title: 'Product upload / complete', detail: 'AI content while uploading a product or "complete product"' },
  longform: { title: 'Long-form', detail: 'Blog and CMS writing' },
};

export interface ProviderSelection {
  primary: AiProvider;
  overrides: Record<AiTask, TaskOverride>;
  fallbackEnabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ProviderStatus {
  keySet: boolean;
  configured: boolean;
  usable: boolean;
  claudeEnabledFlag?: boolean;
  models: Record<string, string>;
  visionDetail?: string;
  configProblems?: string[];
  lastError: { kind: string; message: string; at?: string } | null;
  breaker: { kind: string; openUntil: string; message: string } | null;
  reason: string | null;
}

export interface EffectiveTask {
  selected?: AiProvider;
  provider: AiProvider | null;
  fellBackFrom?: AiProvider;
  problem?: string;
}

export interface ProviderSelectionView {
  selection: ProviderSelection;
  providers: Record<AiProvider, ProviderStatus>;
  effective: Record<AiTask, EffectiveTask>;
}

export interface EffectiveProviders {
  primary: AiProvider;
  fallbackEnabled: boolean;
  tasks: Record<AiTask, EffectiveTask>;
}

export interface ProviderTestResult {
  ok: boolean;
  provider: AiProvider;
  model: string;
  latencyMs: number;
  errorKind?: string;
  message?: string;
}

export type ProviderSelectionInput = Partial<Pick<ProviderSelection, 'primary' | 'fallbackEnabled'>> & {
  overrides?: Partial<Record<AiTask, TaskOverride>>;
};

const BASE = '/ai/provider-selection';

export const aiProviderApi = {
  get: () => apiClient.get<ProviderSelectionView>(BASE),
  save: (input: ProviderSelectionInput) => apiClient.put<ProviderSelectionView>(BASE, input),
  test: (provider: AiProvider) => apiClient.post<ProviderTestResult>(`${BASE}/test`, { provider }, { timeoutMs: 60_000 }),
  effective: () => apiClient.get<EffectiveProviders>(`${BASE}/effective`),
};
