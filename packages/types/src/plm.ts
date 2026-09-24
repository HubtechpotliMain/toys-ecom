import { z } from 'zod';

export const productStatusValues = [
  'draft',
  'pending_approval',
  'changes_requested',
  'approved',
  'scheduled',
  'published',
  'archived',
] as const;

export type ProductStatus = (typeof productStatusValues)[number];

export const plmStepValues = [
  'basic',
  'classification',
  'media',
  'variants',
  'pricing',
  'inventory',
  'shipping',
  'seo',
  'preview',
  'approval',
] as const;

export type PlmStep = (typeof plmStepValues)[number];

export const plmStepSchema = z.enum(plmStepValues);

export interface PlmDraft {
  id: string;
  productId: string;
  step: PlmStep;
  data: Record<string, unknown>;
  status: 'draft' | 'submitted';
  version: number;
  updatedAt: string;
}

export interface ProductHealthBreakdown {
  images: boolean;
  seo: boolean;
  description: boolean;
  variants: boolean;
  pricing: boolean;
  inventory: boolean;
  shipping: boolean;
  attributes: boolean;
  media: boolean;
}

export interface ProductHealthScore {
  score: number; // 0..100
  breakdown: ProductHealthBreakdown;
}

export interface PlmDashboardKpis {
  totalProducts: number;
  draftProducts: number;
  publishedProducts: number;
  /** Active = published + isActive */
  activeProducts: number;
  pendingApproval: number;
  rejectedProducts: number;
  archivedProducts: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  missingSeo: number;
  missingImages: number;
  missingVariants: number;
  missingPricing: number;
  categoriesCount: number;
  brandsCount: number;
  collectionsCount: number;
}

export interface PlmDashboardSeriesPoint {
  key: string;
  value: number;
}

export interface PlmDashboardResponse {
  kpis: PlmDashboardKpis;
  createdPerMonth: PlmDashboardSeriesPoint[];
  statusDistribution: PlmDashboardSeriesPoint[];
  inventoryStatus: PlmDashboardSeriesPoint[];
  categoryDistribution: PlmDashboardSeriesPoint[];
  brandDistribution: PlmDashboardSeriesPoint[];
  recentlyEdited: Array<{
    id: string;
    name: string;
    slug: string;
    status: ProductStatus;
    updatedAt: string;
  }>;
}

export const plmSearchQuerySchema = z.object({
  q: z.string().optional(),
  status: z.enum(productStatusValues).optional(),
  categoryId: z.string().uuid().optional(),
  brandId: z.string().uuid().optional(),
  collectionId: z.string().uuid().optional(),
  tag: z.string().optional(),
  visibility: z.enum(['active', 'inactive']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  page: z.coerce.number().int().min(1).default(1),
});

export type PlmSearchQuery = z.infer<typeof plmSearchQuerySchema>;

export interface PlmSearchResultItem {
  id: string;
  name: string;
  slug: string;
  status: ProductStatus;
  isActive: boolean;
  basePrice: string;
  imageUrl: string | null;
  brandName: string | null;
  updatedAt: string;
  health: ProductHealthScore;
}

export interface PlmSearchResponse {
  data: PlmSearchResultItem[];
  meta: { page: number; limit: number; total: number; hasMore: boolean };
}

export const plmUpsertDraftSchema = z.object({
  step: plmStepSchema,
  data: z.record(z.unknown()),
});

export type PlmUpsertDraftInput = z.infer<typeof plmUpsertDraftSchema>;

export type QualityBadge = 'excellent' | 'good' | 'needs_improvement' | 'critical';
export type ChecklistStatus = 'ok' | 'warn' | 'missing';

export interface ProductReadinessChecklistItem {
  key: string;
  label: string;
  status: ChecklistStatus;
  suggestion?: string;
}

export interface ProductReadiness {
  overallScore: number;
  publishReadyPercent: number;
  badge: QualityBadge;
  checklist: ProductReadinessChecklistItem[];
  estimatedSeoScore: number;
  estimatedConversion: 'low' | 'medium' | 'high';
  missingMandatory: string[];
}

export interface ReadinessDashboard {
  readyToPublish: number;
  blocked: number;
  needsImprovement: number;
  topMissing: Array<{ key: string; count: number }>;
}

export const bulkOperationTypes = [
  'status_change',
  'publish',
  'archive',
  'restore',
  'delete',
  'pricing',
  'inventory_adjust',
  'tags',
  'category',
  'brand',
  'collection_assign',
  'ai_seo',
  'ai_description',
  'shipping',
  'attribute_update',
  'export_csv',
  'import_csv',
] as const;

export type BulkOperationType = (typeof bulkOperationTypes)[number];

export interface WorkflowEventItem {
  id: string;
  productId: string;
  fromStatus: string | null;
  toStatus: string;
  action: string;
  notes: string | null;
  actorId: string | null;
  createdAt: string;
}


// ─── Lifecycle guidance (GET /admin/plm/products/:id/lifecycle) ─────────────
// Mirrors apps/api/src/modules/plm/governance/lifecycle-guidance.ts.

export type ProductLifecycleWizardStep =
  | 'basic' | 'media' | 'attributes' | 'variants' | 'pricing' | 'inventory' | 'content'
  | 'specifications' | 'compliance' | 'gifting' | 'seo' | 'discovery' | 'preview' | 'review' | 'approval';

export interface ProductLifecycleBlocker {
  key: string;
  label: string;
  step: ProductLifecycleWizardStep;
  severity: 'critical' | 'warning';
  suggestion?: string;
}

export type ProductLifecycleActionCode =
  | 'complete_step' | 'review' | 'submit_for_review' | 'approve' | 'publish' | 'publish_changes' | 'published' | 'restore' | 'wait_for_approver';

export interface ProductLifecycleNextAction {
  code: ProductLifecycleActionCode;
  label: string;
  step: ProductLifecycleWizardStep;
  enabled: boolean;
  reason?: string;
}

export interface ProductLifecycleGuidance {
  status: 'draft' | 'pending_approval' | 'changes_requested' | 'approved' | 'scheduled' | 'published' | 'archived';
  statusLabel: string;
  /** True when the product is published and has saved-but-unpublished edits. */
  hasUnpublishedChanges: boolean;
  progress: { completed: number; total: number };
  blockers: ProductLifecycleBlocker[];
  warnings: ProductLifecycleBlocker[];
  gates: {
    dataComplete: boolean;
    completeness: { value: number; min: number; ok: boolean };
    quality: { value: number; min: number; ok: boolean };
    approval: { required: boolean; ok: boolean };
  };
  canSubmitForReview: boolean;
  canApprove: boolean;
  canPublish: boolean;
  headline: string;
  nextAction: ProductLifecycleNextAction;
  permissions: { write: boolean; approve: boolean; publish: boolean; override: boolean; isCreator: boolean };
}
