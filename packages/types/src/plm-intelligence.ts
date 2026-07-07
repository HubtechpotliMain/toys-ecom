import { z } from 'zod';

export const analyticsPeriodValues = ['day', 'week', 'month', 'year', 'custom'] as const;
export type AnalyticsPeriod = (typeof analyticsPeriodValues)[number];

export const productAnalyticsFilterSchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  period: z.enum(analyticsPeriodValues).default('month'),
  brandId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  collectionId: z.string().uuid().optional(),
  ageGroup: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ProductAnalyticsFilter = z.infer<typeof productAnalyticsFilterSchema>;

export const leaderboardTypes = [
  'top_selling',
  'top_viewed',
  'least_performing',
  'fast_moving',
  'slow_moving',
  'never_purchased',
  'low_ctr',
  'missing_seo',
  'missing_images',
  'missing_reviews',
  'missing_inventory',
] as const;

export type LeaderboardType = (typeof leaderboardTypes)[number];

export interface ProductAnalyticsKpis {
  totalViews: number;
  uniqueVisitors: number;
  clickRate: number;
  addToCartRate: number;
  wishlistCount: number;
  purchaseCount: number;
  conversionRate: number;
  revenue: string;
  averageOrderValue: string;
  repeatPurchases: number;
  returnRate: number;
  refundRate: number;
  averageRating: number;
  reviewCount: number;
  stockMovement: number;
  inventoryTurnover: number;
  trendingScore: number;
  popularityScore: number;
  customerInterestScore: number;
}

export interface AnalyticsTrendPoint {
  date: string;
  value: number;
}

export interface ProductAnalyticsDashboard {
  kpis: ProductAnalyticsKpis;
  revenueTrend: AnalyticsTrendPoint[];
  viewsTrend: AnalyticsTrendPoint[];
  ordersTrend: AnalyticsTrendPoint[];
  conversionTrend: AnalyticsTrendPoint[];
  inventoryTrend: AnalyticsTrendPoint[];
}

export interface LeaderboardItem {
  productId: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  metricValue: number;
  secondaryValue?: number;
}

export interface LeaderboardResponse {
  type: LeaderboardType;
  items: LeaderboardItem[];
  nextCursor: string | null;
}

export const productRelationTypes = [
  'related',
  'similar',
  'also_bought',
  'frequently_bought_together',
  'recently_viewed',
  'recently_purchased',
  'continue_shopping',
  'same_category',
  'same_brand',
  'same_collection',
  'same_age_group',
  'same_price_range',
  'premium_alternative',
  'budget_alternative',
  'accessories',
  'replacement',
  'bundle',
  'cross_sell',
  'upsell',
  'complete_collection',
] as const;

export type ProductRelationType = (typeof productRelationTypes)[number];

export const relationshipStrategies = [
  'category',
  'brand',
  'collection',
  'tags',
  'price',
  'popularity',
  'sales',
  'inventory',
  'age_group',
  'co_purchase',
] as const;

export type RelationshipStrategy = (typeof relationshipStrategies)[number];

export interface ProductRelationItem {
  id: string;
  productId: string;
  relatedProductId: string;
  relatedProductName: string;
  relatedProductSlug: string;
  relatedImageUrl: string | null;
  type: ProductRelationType;
  source: 'manual' | 'auto';
  priority: number;
  sortOrder: number;
  isActive: boolean;
  notes: string | null;
}

export interface ProductRelationshipRule {
  id: string;
  relationType: ProductRelationType;
  strategy: RelationshipStrategy;
  priority: number;
  maxResults: number;
  isActive: boolean;
  config: Record<string, unknown>;
}

export const importExportFormats = ['csv', 'xlsx', 'json'] as const;
export type ImportExportFormat = (typeof importExportFormats)[number];

export const importExportJobTypes = ['import', 'export'] as const;
export type ImportExportJobType = (typeof importExportJobTypes)[number];

export const importExportStatuses = [
  'pending',
  'mapping',
  'previewing',
  'processing',
  'completed',
  'completed_with_errors',
  'failed',
  'rolled_back',
] as const;

export type ImportExportStatus = (typeof importExportStatuses)[number];

export interface ImportExportJob {
  id: string;
  jobType: ImportExportJobType;
  format: ImportExportFormat;
  status: ImportExportStatus;
  fileKey: string | null;
  columnMapping: Record<string, string>;
  filters: Record<string, unknown>;
  totalRows: number;
  processed: number;
  failed: number;
  errorReport: Array<{ row: number; field?: string; message: string }>;
  rollbackSnapshotId: string | null;
  createdBy: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface ImportPreviewRow {
  row: number;
  data: Record<string, string>;
  valid: boolean;
  errors: string[];
}

export interface ImportPreviewResponse {
  jobId: string;
  totalRows: number;
  preview: ImportPreviewRow[];
  validCount: number;
  errorCount: number;
}

export type ValidationSeverity = 'critical' | 'warning' | 'ok';

export interface ValidationCheckItem {
  key: string;
  label: string;
  section: string;
  severity: ValidationSeverity;
  status: 'ok' | 'warn' | 'missing';
  suggestion?: string;
}

export interface ProductValidationResult {
  readinessScore: number;
  publishBlocked: boolean;
  canOverride: boolean;
  sections: Array<{ key: string; label: string; complete: boolean; score: number }>;
  checklist: ValidationCheckItem[];
  criticalFailures: string[];
  warnings: string[];
}

export interface ValidationDashboard {
  totalProducts: number;
  publishReady: number;
  blocked: number;
  needsAttention: number;
  topIssues: Array<{ key: string; label: string; count: number }>;
}
