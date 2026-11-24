import type {
  AdminCategoryDetail,
  AdminCategoryListItem,
  MediaAssetItem,
  OrderStatus,
  PaymentStatus,
} from '@repo/types';
import { getAdminApiBase, getAdminMediaUploadBase } from '../api-base';
import { ApiError, apiClient } from '../api-client';
import { getAdminAccessToken } from '../auth-store';
// Media upload posts straight to Railway instead of going through apiClient,
// so it does not inherit apiClient's request logging. Wire it up explicitly —
// this is the flow that failed in production with nothing in the console
// beyond the browser's own red line.
import { createRequestId, logApiRequest } from './logger';
import {
  ADMIN_CATALOG_LIST_LIMIT,
  clampAdminListLimit,
  normalizeAdminCollectionList,
} from '../admin-catalog-list';

export { ApiError, ADMIN_CATALOG_LIST_LIMIT };

export interface DashboardStats {
  totalRevenue: string;
  totalOrders: number;
  totalCustomers: number;
  totalProducts: number;
  pendingOrders: number;
  lowStockItems: number;
  recentOrders: OrderListItem[];
  revenueChart: { date: string; revenue: string }[];
}

export interface OrderListItem {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillmentStatus?: string;
  paymentMethod?: string | null;
  totalAmount: string;
  itemCount: number;
  warehouseId?: string | null;
  channel?: string;
  createdAt: string;
  /** Derived server-side from verified evidence (order-fulfillment-policy). */
  paymentState?: string;
  paymentSettled?: boolean;
  fulfillmentEligible?: boolean;
  stage?: string;
  nextAction?: string;
  blocker?: { code: string; message: string } | null;
  unitCount?: number;
  codFee?: string;
  currency?: string;
  shippingCity?: string | null;
  shipment?: OrderShipmentSummary | null;
  /** First line item's product image, for the row thumbnail. */
  thumbnail?: { imageUrl: string | null; productName: string } | null;
}

export interface OrderShipmentSummary {
  status?: string | null;
  awbCode?: string | null;
  courierName?: string | null;
  hasLabel?: boolean;
  created?: boolean;
}

export interface OrdersOverview {
  tabs: Record<
    'queue' | 'all' | 'payment_issues' | 'cancelled' | 'to_process' | 'processing' | 'ready_to_ship' | 'in_transit' | 'delivered' | 'returns_rto',
    number
  >;
  cards: {
    toProcess: { count: number; value: string };
    processing: { count: number };
    readyToShip: { count: number; value: string };
    inTransit: { count: number; value: string };
    deliveredToday: { count: number; previous: number };
    paymentIssues: { count: number; value: string };
    codToCollect: { count: number; value: string; deliveredUnrecordedCount: number; deliveredUnrecordedValue: string };
    prepaidCollected: { today: string; yesterday: string };
    /** COD cash recorded as received (admin-recorded remittances). */
    codCollected?: { today: string; yesterday: string };
    placedToday: number;
  };
  currency: string;
  timezone: string;
  dayStart: string;
  generatedAt: string;
}

export interface BulkOrderResult {
  total: number;
  succeeded: number;
  failed: number;
  results: Array<{ id: string; orderNumber?: string; ok: boolean; error?: string }>;
}

export interface OrderDetail extends Omit<OrderListItem, 'shipment'> {
  subtotal?: string;
  discountAmount?: string;
  shippingAmount?: string;
  taxAmount?: string;
  cgst?: string;
  sgst?: string;
  igst?: string;
  cancelledAt?: string | null;
  adminTransitions?: string[];
  /** Present on COD orders: whether collection can be recorded now, and why not. */
  codCollection?: { expectedAmount: string; blocker: { code: string; message: string } | null } | null;
  fulfillment?: {
    paymentState: string;
    paymentSettled: boolean;
    eligible: boolean;
    stage: string;
    nextAction: string;
    blocker: { code: string; message: string } | null;
    evidence: { verifiedCapture: boolean; codConfirmed: boolean };
  };
  payments?: Array<{
    id: string;
    cashfreeOrderId: string | null;
    cashfreePaymentId: string | null;
    amount: string;
    currency: string;
    status: string;
    paymentMethod: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  refunds?: Array<{
    id: string;
    refundNumber: string | null;
    amount: string;
    refundType: string;
    refundMethod: string;
    status: string;
    reason: string | null;
    providerRefundId: string | null;
    processedAt: string | null;
    createdAt: string;
  }>;
  items: {
    id: string;
    productName: string;
    variantAttributes: Record<string, string>;
    quantity: number;
    unitPrice: string;
    totalPrice: string;
    variantSku?: string;
    imageUrl?: string | null;
    productSlug?: string | null;
  }[];
  shippingAddress: Record<string, string>;
  billingAddress?: Record<string, string>;
  notes?: string;
  canCancel?: boolean;
  allowedTransitions?: string[];
  statusHistory?: Array<{
    id: string;
    eventType?: string;
    fromStatus: string | null;
    toStatus: string;
    paymentStatusFrom?: string | null;
    paymentStatusTo?: string | null;
    actorId?: string | null;
    /** Present for admins only: reasons, references and before/after values. */
    metadata?: Record<string, unknown> | null;
    actorType?: string;
    notes: string | null;
    createdAt: string;
  }>;
  shipment?: {
    id?: string;
    awbCode?: string | null;
    courierName?: string | null;
    courierId?: string | null;
    labelUrl?: string | null;
    status?: string;
    trackingUrl?: string | null;
    shiprocketShipmentId?: string | null;
    warehouseId?: string | null;
  } | null;
  warehouseId?: string | null;
}

export interface PaginatedParams {
  page?: number;
  limit?: number;
  q?: string;
  status?: string;
  [key: string]: string | number | boolean | undefined;
}

export const dashboardApi = {
  getStats: (opts?: { signal?: AbortSignal }) =>
    apiClient.get<DashboardStats>('/dashboard/stats', undefined, opts),
};

export const plmApi = {
  dashboard: () => apiClient.get('/plm/dashboard'),
  readinessDashboard: () => apiClient.get('/plm/readiness-dashboard'),
  approvalQueue: (params?: PaginatedParams) => apiClient.get('/plm/approval-queue', params),
  publishingQueue: () => apiClient.get('/plm/publishing-queue'),
  search: (params?: PaginatedParams, opts?: { signal?: AbortSignal }) => apiClient.get('/plm/products/search', params, opts),
  createDraftProduct: (data: unknown) => apiClient.post('/plm/products', data),
  ensureSkeleton: (id: string) => apiClient.post(`/plm/products/${id}/ensure-skeleton`, {}),
  getDraft: (id: string, step: string) => apiClient.get(`/plm/products/${id}/step/${step}`),
  upsertDraft: (id: string, step: string, data: unknown) => apiClient.patch(`/plm/products/${id}/step/${step}`, data),
  validateStep: (id: string, step: string, data: unknown) => apiClient.post(`/plm/products/${id}/validate/${step}`, data),
  submitApproval: (id: string, data?: unknown) => apiClient.post(`/plm/products/${id}/submit-approval`, data ?? {}),
  approve: (id: string, data?: { notes?: string; override?: boolean }) => apiClient.post(`/plm/products/${id}/approve`, data ?? {}),
  requestChanges: (id: string, notes: string) => apiClient.post(`/plm/products/${id}/request-changes`, { notes }),
  reject: (id: string, reason: string) => apiClient.post(`/plm/products/${id}/reject`, { reason }),
  bulkApproval: (data: { productIds: string[]; action: 'approve' | 'reject'; notes?: string }) =>
    apiClient.post('/plm/products/bulk-approval', data),
  publish: (id: string, data?: { override?: boolean }) => apiClient.post(`/plm/products/${id}/publish`, data ?? {}),
  publishChanges: (id: string, data?: { override?: boolean }) => apiClient.post(`/plm/products/${id}/publish-changes`, data ?? {}),
  unpublish: (id: string) => apiClient.post(`/plm/products/${id}/unpublish`, {}),
  schedulePublish: (id: string, data: { publishAt: string; unpublishAt?: string }) =>
    apiClient.post(`/plm/products/${id}/schedule-publish`, data),
  previewToken: (id: string) => apiClient.get(`/plm/products/${id}/preview-token`),
  quality: (id: string) => apiClient.get(`/plm/products/${id}/quality`),
  /** Status, blockers and the next action for the signed-in admin (same rules as submit/approve/publish). */
  lifecycle: (id: string) => apiClient.get(`/plm/products/${id}/lifecycle`),
  completeness: (id: string) => apiClient.get(`/plm/products/${id}/completeness`),
  archive: (id: string) => apiClient.post(`/plm/products/${id}/archive`, {}),
  restore: (id: string) => apiClient.post(`/plm/products/${id}/restore`, {}),
  delete: (id: string) => apiClient.delete(`/plm/products/${id}`),
  versions: (id: string, params?: PaginatedParams) => apiClient.get(`/plm/products/${id}/versions`, params),
  compareVersions: (id: string, from: string, to: string) =>
    apiClient.get(`/plm/products/${id}/versions/compare`, { from, to }),
  restoreVersion: (id: string, versionId: string) => apiClient.post(`/plm/products/${id}/versions/${versionId}/restore`, {}),
  activity: (id: string, limit?: number) => apiClient.get(`/plm/products/${id}/activity`, { limit }),
  workflowHistory: (id: string) => apiClient.get(`/plm/products/${id}/workflow-history`),
  startBulk: (data: { operation: string; productIds: string[]; params?: Record<string, unknown> }) =>
    apiClient.post('/plm/bulk', data),
  getBulk: (id: string) => apiClient.get(`/plm/bulk/${id}`),
  bulkReport: (id: string) => apiClient.get(`/plm/bulk/${id}/report`),
  notifications: () => apiClient.get('/plm/notifications'),
  setImages: (id: string, images: Array<{ url: string; alt?: string | null; variantId?: string | null }>) =>
    apiClient.post(`/plm/products/${id}/media/images`, { images }),
  analyticsDashboard: (params?: PaginatedParams) => apiClient.get('/plm/analytics/dashboard', params),
  analyticsLeaderboard: (type: string, params?: PaginatedParams) => apiClient.get(`/plm/analytics/leaderboards/${type}`, params),
  productAnalytics: (id: string, params?: PaginatedParams) => apiClient.get(`/plm/analytics/products/${id}`, params),
  listRelationships: (id: string, type?: string) => apiClient.get(`/plm/products/${id}/relationships`, type ? { type } : undefined),
  createRelationship: (id: string, data: unknown) => apiClient.post(`/plm/products/${id}/relationships`, data),
  updateRelationship: (id: string, data: unknown) => apiClient.patch(`/plm/relationships/${id}`, data),
  deleteRelationship: (id: string) => apiClient.delete(`/plm/relationships/${id}`),
  listRelationshipRules: () => apiClient.get('/plm/relationship-rules'),
  upsertRelationshipRule: (data: unknown) => apiClient.post('/plm/relationship-rules', data),
  deleteRelationshipRule: (id: string) => apiClient.delete(`/plm/relationship-rules/${id}`),
  regenerateRelationships: (id: string) => apiClient.post(`/plm/products/${id}/relationships/regenerate`, {}),
  listOptions: (productId: string) => apiClient.get(`/plm/products/${productId}/options`),
  upsertOption: (productId: string, data: { code: string; name: string; sortOrder?: number }) =>
    apiClient.post(`/plm/products/${productId}/options`, data),
  listOptionValues: (optionId: string) => apiClient.get(`/plm/options/${optionId}/values`),
  upsertOptionValue: (optionId: string, data: { value: string; sortOrder?: number }) =>
    apiClient.post(`/plm/options/${optionId}/values`, data),
  renameOptionValue: (valueId: string, data: { value: string }) =>
    apiClient.patch(`/plm/option-values/${valueId}`, data),
  removeOptionValue: (valueId: string) => apiClient.delete(`/plm/option-values/${valueId}`),
  listVariantsLifecycle: (productId: string) => apiClient.get(`/plm/products/${productId}/variants`),
  applyVariantConfig: (
    productId: string,
    data: {
      renames?: Array<{ valueId: string; newValue: string }>;
      adds?: Array<{ optionId: string; value: string; sortOrder?: number }>;
      removes?: Array<{ valueId: string }>;
      createMissing?: boolean;
    },
  ) => apiClient.post(`/plm/products/${productId}/variants/apply-config`, data),
  generateVariants: (productId: string) => apiClient.post(`/plm/products/${productId}/variants/generate`, {}),
  startImport: (data: { content: string; format?: string }) => apiClient.post('/plm/import', data),
  mapImport: (jobId: string, mapping: Record<string, string>) => apiClient.post(`/plm/import/${jobId}/map`, { mapping }),
  previewImport: (jobId: string) => apiClient.post(`/plm/import/${jobId}/preview`, {}),
  executeImport: (jobId: string) => apiClient.post(`/plm/import/${jobId}/execute`, {}),
  getImportExportJob: (jobId: string) => apiClient.get(`/plm/import-export/${jobId}`),
  listImportExportJobs: () => apiClient.get('/plm/import-export'),
  startExport: (data: { filters?: Record<string, unknown>; productIds?: string[] }) => apiClient.post('/plm/export', data),
  exportTemplate: () => apiClient.get<{ csv: string }>('/plm/export/template'),
  validateProduct: (id: string) => apiClient.get(`/plm/products/${id}/validation`),
  validationDashboard: () => apiClient.get('/plm/validation/dashboard'),
};

/** Enterprise Catalog Management (PIM structure) — Phase 0.5 */
export const pimApi = {
  productTypes: () => apiClient.get('/pim/product-types'),
  createProductType: (data: unknown) => apiClient.post('/pim/product-types', data),
  updateProductType: (id: string, data: unknown) => apiClient.patch(`/pim/product-types/${id}`, data),
  attributeGroups: () => apiClient.get('/pim/attribute-groups'),
  createAttributeGroup: (data: unknown) => apiClient.post('/pim/attribute-groups', data),
  updateAttributeGroup: (id: string, data: unknown) => apiClient.patch(`/pim/attribute-groups/${id}`, data),
  attributes: () => apiClient.get('/pim/attributes'),
  createAttribute: (data: unknown) => apiClient.post('/pim/attributes', data),
  updateAttribute: (id: string, data: unknown) => apiClient.patch(`/pim/attributes/${id}`, data),
  attributeSets: () => apiClient.get('/pim/attribute-sets'),
  attributeSetDetail: (id: string) => apiClient.get(`/pim/attribute-sets/${id}`),
  createAttributeSet: (data: unknown) => apiClient.post('/pim/attribute-sets', data),
  updateAttributeSet: (id: string, data: unknown) => apiClient.patch(`/pim/attribute-sets/${id}`, data),
  addSetAttribute: (setId: string, data: unknown) => apiClient.post(`/pim/attribute-sets/${setId}/attributes`, data),
  removeSetAttribute: (setId: string, attributeId: string) =>
    apiClient.delete(`/pim/attribute-sets/${setId}/attributes/${attributeId}`),
  setBrandScopes: (setId: string, brandIds: string[]) =>
    apiClient.put(`/pim/attribute-sets/${setId}/brands`, { brandIds }),
  templates: () => apiClient.get('/pim/templates'),
  template: (id: string) => apiClient.get(`/pim/templates/${id}`),
  createTemplate: (data: unknown) => apiClient.post('/pim/templates', data),
  updateTemplate: (id: string, data: unknown) => apiClient.patch(`/pim/templates/${id}`, data),
  rules: () => apiClient.get('/pim/rules'),
  resolveRules: (params?: { categoryId?: string; productTypeId?: string; brandId?: string }) =>
    apiClient.get('/pim/rules/resolve', params),
  createRule: (data: unknown) => apiClient.post('/pim/rules', data),
  updateRule: (id: string, data: unknown) => apiClient.patch(`/pim/rules/${id}`, data),
  deleteRule: (id: string) => apiClient.delete(`/pim/rules/${id}`),
  form: (params?: { categoryId?: string; productTypeId?: string; brandId?: string; productId?: string }) =>
    apiClient.get('/pim/form', params),
  brandDefaults: (brandId: string) => apiClient.get(`/pim/brands/${brandId}/defaults`),
  upsertBrandDefaults: (brandId: string, data: unknown) => apiClient.put(`/pim/brands/${brandId}/defaults`, data),
  setCategoryProductType: (categoryId: string, productTypeId: string) =>
    apiClient.put(`/pim/categories/${categoryId}/product-type`, { productTypeId }),
  preview: (productId: string, viewport: 'desktop' | 'mobile' = 'desktop') =>
    apiClient.get(`/pim/products/${productId}/preview`, { viewport }),
  productView: (productId: string) => apiClient.get(`/pim/products/${productId}/view`),
  intelligence: (productId: string) => apiClient.get(`/pim/products/${productId}/intelligence`),
  computeIntelligence: (productId: string) => apiClient.post(`/pim/products/${productId}/intelligence/compute`, {}),
  seo: (productId: string) => apiClient.get(`/pim/products/${productId}/seo`),
  upsertSeo: (productId: string, data: unknown) => apiClient.put(`/pim/products/${productId}/seo`, data),
  content: (productId: string) => apiClient.get(`/pim/products/${productId}/content`),
  upsertContent: (productId: string, section: string, data: unknown) =>
    apiClient.put(`/pim/products/${productId}/content/${section}`, data),
  compliance: (productId: string) => apiClient.get(`/pim/products/${productId}/compliance`),
  upsertCompliance: (productId: string, data: unknown) => apiClient.put(`/pim/products/${productId}/compliance`, data),
  gifting: (productId: string) => apiClient.get(`/pim/products/${productId}/gifting`),
  upsertGifting: (productId: string, data: unknown) => apiClient.put(`/pim/products/${productId}/gifting`, data),
  extension: (productId: string) => apiClient.get(`/pim/products/${productId}/extension`),
  upsertExtension: (productId: string, data: unknown) => apiClient.put(`/pim/products/${productId}/extension`, data),
  attributeValues: (productId: string) => apiClient.get(`/pim/products/${productId}/attributes`),
  saveAttributeValue: (productId: string, attributeId: string, data: unknown) =>
    apiClient.put(`/pim/products/${productId}/attributes/${attributeId}`, data),
  families: () => apiClient.get('/pim/families'),
  specifications: (productId: string) => apiClient.get(`/pim/products/${productId}/specifications`),
  replaceSpecifications: (productId: string, data: { rows: Array<{ key: string; value: string; sortOrder?: number; group?: string | null }> }) =>
    apiClient.put(`/pim/products/${productId}/specifications`, data),
  setCollections: (productId: string, collectionIds: string[]) =>
    apiClient.put(`/pim/products/${productId}/collections`, { collectionIds }),
  media: (productId: string) => apiClient.get(`/pim/products/${productId}/media`),
  replaceMedia: (productId: string, data: { items: Array<{ assetId: string; role: string; variantId?: string | null; sortOrder?: number }> }) =>
    apiClient.put(`/pim/products/${productId}/media`, data),
  addMedia: (productId: string, data: { assetId: string; role: string; variantId?: string | null; sortOrder?: number }) =>
    apiClient.post(`/pim/products/${productId}/media`, data),
  removeMedia: (productId: string, mediaId: string) => apiClient.delete(`/pim/products/${productId}/media/${mediaId}`),
  searchMeta: (productId: string) => apiClient.get(`/pim/products/${productId}/search-meta`),
  upsertSearchMeta: (productId: string, data: { synonyms?: string[]; keywords?: string[]; hiddenKeywords?: string[]; boost?: number }) =>
    apiClient.put(`/pim/products/${productId}/search-meta`, data),
};

const AI_REQUEST_OPTS = { timeoutMs: 90_000 } as const;

export const aiApi = {
  generateSeo: (data: unknown) => apiClient.post('/ai/seo/generate', data, AI_REQUEST_OPTS),
  pendingContent: (params?: PaginatedParams) => apiClient.get('/ai/content/pending', params),
  approveContent: (id: string) => apiClient.patch(`/ai/content/${id}/approve`, {}),
  rejectContent: (id: string) => apiClient.patch(`/ai/content/${id}/reject`, {}),
  health: () => apiClient.get('/ai/health'),
  providers: () => apiClient.get('/ai/providers'),
  prompts: (params?: { module?: string }) => apiClient.get('/ai/prompts', params),
  promptDetail: (slug: string) => apiClient.get(`/ai/prompts/${slug}`),
  createPrompt: (data: unknown) => apiClient.post('/ai/prompts', data),
  updatePrompt: (slug: string, data: unknown) => apiClient.patch(`/ai/prompts/${slug}`, data),
  createVersion: (slug: string, data: unknown) => apiClient.post(`/ai/prompts/${slug}/versions`, data),
  updateVersion: (slug: string, versionId: string, data: unknown) =>
    apiClient.patch(`/ai/prompts/${slug}/versions/${versionId}`, data),
  promoteVersion: (slug: string, versionId: string, to: 'testing' | 'production') =>
    apiClient.post(`/ai/prompts/${slug}/versions/${versionId}/promote`, { to }),
  rollbackVersion: (slug: string, versionId: string) =>
    apiClient.post(`/ai/prompts/${slug}/versions/${versionId}/rollback`, {}),
  testVersion: (slug: string, versionId: string, variables: Record<string, string>) =>
    apiClient.post(`/ai/prompts/${slug}/versions/${versionId}/test`, { variables }),
  compareVersions: (slug: string, fromVersionId: string, toVersionId: string) =>
    apiClient.post(`/ai/prompts/${slug}/versions/compare`, { fromVersionId, toVersionId }),
  logs: (params?: PaginatedParams) => apiClient.get('/ai/logs', params),
  usage: (days?: number) => apiClient.get('/ai/usage', days ? { days } : undefined),
  analytics: (days?: number) => apiClient.get('/ai/analytics/dashboard', days ? { days } : undefined),
  analyticsUsage: (days?: number) => apiClient.get('/ai/analytics/usage', days ? { days } : undefined),
  analyticsPrompts: (days?: number) => apiClient.get('/ai/analytics/prompts', days ? { days } : undefined),
  analyticsProviders: (days?: number) => apiClient.get('/ai/analytics/providers', days ? { days } : undefined),
  analyticsCost: (days?: number) => apiClient.get('/ai/analytics/cost', days ? { days } : undefined),
  logDetail: (id: string) => apiClient.get(`/ai/analytics/logs/${id}`),
  cost: (days?: number) => apiClient.get('/ai/cost', days ? { days } : undefined),
  cacheStats: () => apiClient.get('/ai/cache/stats'),
  invalidateCache: (pattern?: string) =>
    apiClient.post('/ai/cache/invalidate', pattern ? { pattern } : {}),
  jobs: (params?: PaginatedParams & { status?: string }) =>
    apiClient.get('/ai/jobs', params),
  job: (id: string) => apiClient.get(`/ai/jobs/${id}`),
  createJob: (data: unknown) => apiClient.post('/ai/jobs', data),
  cancelJob: (id: string) => apiClient.post(`/ai/jobs/${id}/cancel`, {}),
  redispatchJob: (id: string) => apiClient.post(`/ai/jobs/${id}/redispatch`, {}),
  forceFailJob: (id: string) => apiClient.post(`/ai/jobs/${id}/force-fail`, {}),
  activeProductCompleteJob: (productId: string) =>
    apiClient.get(`/ai/services/product/${productId}/active-job`),
  /** Sync product complete — default wizard path (awaits Gemini, no job queue). */
  generateCompleteProductSync: (
    data: { productId: string },
    opts?: { signal?: AbortSignal; timeoutMs?: number },
  ) =>
    apiClient.post('/ai/services/product/generate-complete?mode=sync', data, {
      ...AI_REQUEST_OPTS,
      ...opts,
    }),
  restartProductComplete: (data: { productId: string }) =>
    apiClient.post('/ai/services/product/generate-complete/restart', data),
  /** Async product complete — returns { id, jobId, status, async: true }. Poll via job(). */
  enqueueProductComplete: (data: { productId: string }) =>
    apiClient.post('/ai/services/product/generate-complete?mode=async', data),
  /** @deprecated Prefer enqueueProductComplete + poll; kept as alias. */
  generateCompleteProduct: (data: { productId: string }) =>
    apiClient.post('/ai/services/product/generate-complete', data),
  productContent: (data: { productId: string; fields: string[] }) =>
    apiClient.post('/ai/services/product/content', data),
  seoProductMeta: (data: { productId: string; fields: string[] }) =>
    apiClient.post('/ai/services/seo/product-meta', data, AI_REQUEST_OPTS),
  bulkSeoProductMeta: (data: { productIds: string[]; fields: string[] }) =>
    apiClient.post('/ai/services/seo/bulk-product-meta', data, AI_REQUEST_OPTS),
  /** Product list with SEO state, last AI run and pending drafts (Bulk AI SEO). */
  seoCatalog: (params?: Record<string, string | number | boolean | undefined>) =>
    apiClient.get('/ai/services/seo/catalog', params),
  seoCatalogIds: (params?: Record<string, string | number | boolean | undefined>) =>
    apiClient.get('/ai/services/seo/catalog/ids', params),
  seoDrafts: (params?: Record<string, string | number | boolean | undefined>) =>
    apiClient.get('/ai/services/seo/drafts', params),
  approveSeoDrafts: (ids: string[]) =>
    apiClient.post('/ai/services/seo/drafts/approve', { ids }, AI_REQUEST_OPTS),
  approveSeoDraft: (id: string, content?: string) =>
    apiClient.post(`/ai/services/seo/drafts/${id}/approve`, content === undefined ? {} : { content }, AI_REQUEST_OPTS),
  rejectSeoDrafts: (ids: string[], reason?: string) =>
    apiClient.post('/ai/services/seo/drafts/reject', { ids, ...(reason ? { reason } : {}) }, AI_REQUEST_OPTS),
  seoBulkPlan: (productIds: string[], mode: 'only_missing' | 'all') =>
    apiClient.post('/ai/services/seo/bulk-plan', { productIds, mode }, AI_REQUEST_OPTS),
  seoBulkGenerate: (productIds: string[], mode: 'only_missing' | 'all') =>
    apiClient.post('/ai/services/seo/bulk-generate', { productIds, mode }, AI_REQUEST_OPTS),
  seoPageMeta: (data: unknown) => apiClient.post('/ai/services/seo/page-meta', data, AI_REQUEST_OPTS),
  marketingCampaign: (data: unknown) => apiClient.post('/ai/services/marketing/campaign', data),
  marketingEmail: (data: unknown) => apiClient.post('/ai/services/marketing/email', data),
  translate: (data: unknown) => apiClient.post('/ai/services/translation/translate', data),
  translateProduct: (productId: string, data: { field: string; targetLocale: string }) =>
    apiClient.post(`/ai/services/translation/product/${productId}`, data),
  imageProductAlt: (data: unknown) => apiClient.post('/ai/services/image/product-alt', data),
};

export const ordersApi = {
  list: (params?: PaginatedParams, opts?: { signal?: AbortSignal }) => apiClient.get('/orders', params, opts),
  dashboardSummary: () => apiClient.get('/orders/dashboard/summary'),
  overview: (params?: PaginatedParams) => apiClient.get<OrdersOverview>('/orders/overview', params),
  kpis: (range?: string) => apiClient.get('/orders/analytics/kpis', range ? { range } : undefined),
  sla: () => apiClient.get('/orders/analytics/sla'),
  reports: (range?: string) =>
    apiClient.get('/orders/analytics/reports', range ? { range } : undefined),
  get: (id: string) => apiClient.get<OrderDetail>(`/orders/${id}`),
  updateStatus: (id: string, status: OrderStatus | string, notes?: string) =>
    apiClient.patch<OrderDetail>(`/orders/${id}/status`, { status, notes }),
  /** Record a delivered COD order's cash as received (payments:write). */
  recordCodCollection: (id: string, data: { amount: number; reference: string; collectedOn: string; notes?: string }) =>
    apiClient.post<OrderDetail>(`/orders/${id}/cod-collection`, data),
  cancel: (id: string, reason?: string) =>
    apiClient.post<OrderDetail>(`/orders/${id}/cancel`, { reason }),
  bulkStatus: (data: { orderIds: string[]; status: string; notes?: string }) =>
    apiClient.post<BulkOrderResult>('/orders/bulk/status', data),
  bulkCancel: (data: { orderIds: string[]; reason?: string }) =>
    apiClient.post<BulkOrderResult>('/orders/bulk/cancel', data),
  export: (data: { orderIds?: string[]; filters?: Record<string, string | undefined> }) =>
    apiClient.post<{ csv: string; count: number; truncated?: boolean }>('/orders/export', data),
  /**
   * Streams the order invoice PDF. Not routed through apiClient — that helper
   * always expects a JSON `{ success, data }` envelope, and this response body
   * is a raw PDF — so it builds the request by hand with the same bearer-token
   * auth apiClient uses.
   */
  downloadInvoice: async (id: string): Promise<Blob> => {
    const base = getAdminApiBase();
    const token = getAdminAccessToken();
    const headers: HeadersInit = {};
    if (token) (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
    const res = await fetch(`${base}/admin/orders/${id}/invoice`, {
      headers,
      credentials: 'include',
    });
    if (!res.ok) throw new ApiError('Invoice download failed', 'INVOICE_DOWNLOAD_FAILED', res.status);
    return res.blob();
  },
};

export const fulfillmentApi = {
  packingQueue: (params?: { limit?: number }) =>
    apiClient.get('/fulfillment/packing-queue', params),
  allocate: (orderId: string, warehouseId?: string) =>
    apiClient.post(`/fulfillment/orders/${orderId}/allocate`, { warehouseId }),
  startPack: (orderId: string) =>
    apiClient.post(`/fulfillment/orders/${orderId}/pack/start`, {}),
  completePack: (orderId: string, data?: unknown) =>
    apiClient.post(`/fulfillment/orders/${orderId}/pack/complete`, data ?? {}),
  packingSlip: (orderId: string) =>
    apiClient.get(`/fulfillment/orders/${orderId}/packing-slip`),
  packingJob: (orderId: string) =>
    apiClient.get(`/fulfillment/orders/${orderId}/packing`),
  /** Records the measured parcel. Works at any packing-job status. */
  recordPackage: (
    orderId: string,
    data: { weightGrams: number; lengthCm: number; widthCm: number; heightCm: number; reason?: string },
  ) => apiClient.post(`/fulfillment/orders/${orderId}/package`, data),
};

export const shippingApi = {
  getShipment: (orderId: string) => apiClient.get(`/shipping/shipments/${orderId}`),
  readiness: (orderId: string) => apiClient.get(`/shipping/shipments/${orderId}/readiness`),
  createShipment: (orderId: string) => apiClient.post(`/shipping/shipments/${orderId}`, {}),
  /** Server creates each shipment through the same guarded path and reports per order. */
  createShipmentsBulk: (orderIds: string[]) =>
    apiClient.post<BulkOrderResult>('/shipping/shipments-bulk', { orderIds }),
  couriers: (orderId: string) => apiClient.get(`/shipping/shipments/${orderId}/couriers`),
  assignAwb: (orderId: string, courierId: number) =>
    apiClient.post(`/shipping/shipments/${orderId}/awb`, { courierId }),
  generateLabel: (orderId: string) =>
    apiClient.post(`/shipping/shipments/${orderId}/label`, {}),
  tracking: (orderId: string) => apiClient.get(`/shipping/shipments/${orderId}/tracking`),
  /** Shiprocket integration diagnostics for the shipping settings page. */
  integrationHealth: () => apiClient.get('/shipping/integration-health'),
  pickupLocations: (refresh = false) =>
    apiClient.get('/shipping/pickup-locations', refresh ? { refresh: 'true' } : undefined),
  markShipped: (orderId: string) =>
    apiClient.post(`/shipping/shipments/${orderId}/mark-shipped`, {}),
};

export const returnsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/returns', params),
  dashboardSummary: () => apiClient.get('/returns/dashboard/summary'),
  get: (id: string) => apiClient.get(`/returns/${id}`),
  approve: (id: string, notes?: string) => apiClient.post(`/returns/${id}/approve`, { notes }),
  reject: (id: string, reason: string) => apiClient.post(`/returns/${id}/reject`, { reason }),
  pickup: (id: string, pickupAt?: string) => apiClient.post(`/returns/${id}/pickup`, { pickupAt }),
  receive: (id: string, notes?: string) => apiClient.post(`/returns/${id}/receive`, { notes }),
  qc: (id: string, data: unknown) => apiClient.post(`/returns/${id}/qc`, data),
  refund: (id: string, data?: unknown) => apiClient.post(`/returns/${id}/refund`, data ?? {}),
};

export const refundsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/refunds', params),
  get: (id: string) => apiClient.get(`/refunds/${id}`),
  refundOrder: (orderId: string, data?: unknown) =>
    apiClient.post(`/refunds/orders/${orderId}`, data ?? {}),
};

export const productsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/products', params),
  get: (id: string) => apiClient.get(`/products/${id}`),
  create: (data: unknown) => apiClient.post('/products', data),
  update: (id: string, data: unknown) => apiClient.put(`/products/${id}`, data),
  delete: (id: string) => apiClient.delete(`/products/${id}`),
  listVariants: (id: string) => apiClient.get(`/products/${id}/variants`),
  createVariant: (id: string, data: unknown) => apiClient.post(`/products/${id}/variants`, data),
  updateVariant: (id: string, variantId: string, data: unknown) =>
    apiClient.patch(`/products/${id}/variants/${variantId}`, data),
  deleteVariant: (id: string, variantId: string) =>
    apiClient.delete(`/products/${id}/variants/${variantId}`),
  listImages: (id: string) => apiClient.get(`/products/${id}/images`),
  addImages: (id: string, images: Array<{ url: string; alt?: string | null }>) =>
    apiClient.post(`/products/${id}/images`, { images }),
  deleteImage: (id: string, imageId: string) => apiClient.delete(`/products/${id}/images/${imageId}`),
};

export const categoriesApi = {
  options: (params?: { q?: string; limit?: number }) =>
    apiClient.get<Array<{ id: string; name: string; slug: string; isActive: boolean }>>('/categories/options', params),
  list: (params?: PaginatedParams & { parentId?: string }) =>
    apiClient.get('/categories', params),
  /**
   * Prefer GET /admin/categories/:id. If the API build is older and that route
   * is missing (Express "Cannot GET …"), hydrate from the list endpoint so Edit still works.
   */
  get: async (id: string) => {
    try {
      return await apiClient.get<AdminCategoryDetail>(`/categories/${id}`);
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 404) throw err;
      const list = await apiClient.get<AdminCategoryListItem[]>('/categories', {
        limit: 200,
      });
      const items = list.data ?? [];
      const item = items.find((c) => c.id === id);
      if (!item) throw err;
      const detail: AdminCategoryDetail = {
        id: item.id,
        name: item.name,
        slug: item.slug,
        description: null,
        imageUrl: item.imageUrl,
        sortOrder: item.sortOrder,
        isActive: item.isActive,
        isFeatured: item.isFeatured ?? false,
        parentId: item.parentId,
        parentName: item.parentName,
        metaTitle: null,
        metaDescription: null,
        productCount: item.productCount ?? 0,
        createdAt: item.updatedAt,
        updatedAt: item.updatedAt,
        subcategories: items
          .filter((c) => c.parentId === id)
          .map((c) => ({
            id: c.id,
            categoryId: id,
            name: c.name,
            slug: c.slug,
            description: null,
            imageUrl: c.imageUrl,
            sortOrder: c.sortOrder,
            isActive: c.isActive,
          })),
      };
      return { ...list, data: detail };
    }
  },
  create: (data: unknown) => apiClient.post('/categories', data),
  update: (id: string, data: unknown) => apiClient.put(`/categories/${id}`, data),
  delete: (id: string) => apiClient.delete(`/categories/${id}`),
  reorder: (items: Array<{ id: string; sortOrder: number }>) =>
    apiClient.put('/categories/reorder', { items }),
  createSubcategory: (categoryId: string, data: unknown) =>
    apiClient.post(`/categories/${categoryId}/subcategories`, data),
  updateSubcategory: (id: string, data: unknown) =>
    apiClient.patch(`/subcategories/${id}`, data),
  deleteSubcategory: (id: string) => apiClient.delete(`/subcategories/${id}`),
};

export const brandsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/brands', params),
  get: async (id: string) => {
    try {
      return await apiClient.get(`/brands/${id}`);
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 404) throw err;
      const list = await apiClient.get('/brands', { limit: 200 });
      const payload = list.data as Array<{ id: string }> | { data: Array<{ id: string }> } | undefined;
      const items = Array.isArray(payload)
        ? payload
        : payload && Array.isArray(payload.data)
          ? payload.data
          : [];
      const item = items.find((b) => b.id === id);
      if (!item) throw err;
      return { ...list, data: item };
    }
  },
  create: (data: unknown) => apiClient.post('/brands', data),
  update: (id: string, data: unknown) => apiClient.put(`/brands/${id}`, data),
  delete: (id: string) => apiClient.delete(`/brands/${id}`),
  reorder: (items: Array<{ id: string; sortOrder: number }>) =>
    apiClient.put('/brands/reorder', { items }),
};

export const couponsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/coupons', params),
  create: (data: unknown) => apiClient.post('/coupons', data),
  update: (id: string, data: unknown) => apiClient.patch(`/coupons/${id}`, data),
  delete: (id: string) => apiClient.delete(`/coupons/${id}`),
};

export const pricingApi = {
  bulkVariantPricing: (items: Array<{ variantId: string; price?: string; compareAtPrice?: string | null; mrp?: string | null; costPrice?: string | null; reason?: string }>) =>
    apiClient.patch('/pricing/variants/bulk', { items }),
  listSchedules: (variantId: string) => apiClient.get(`/pricing/variants/${variantId}/schedules`),
  createSchedule: (variantId: string, data: unknown) => apiClient.post(`/pricing/variants/${variantId}/schedules`, data),
};

export const customersApi = {
  list: (params?: PaginatedParams, opts?: { signal?: AbortSignal }) => apiClient.get('/customers', params, opts),
};

export const inventoryApi = {
  list: (params?: PaginatedParams & { q?: string; lowStock?: boolean; outOfStock?: boolean }) =>
    apiClient.get('/inventory', params),
  dashboardSummary: () => apiClient.get('/inventory/dashboard/summary'),
  get: (variantId: string) => apiClient.get(`/inventory/${variantId}`),
  history: (variantId: string) => apiClient.get(`/inventory/${variantId}/history`),
  adjust: (variantId: string, change: number, changeType: string, notes?: string) =>
    apiClient.patch(`/inventory/${variantId}`, { change, changeType, notes }),
  updateSettings: (variantId: string, data: { lowStockThreshold?: number }) =>
    apiClient.patch(`/inventory/${variantId}/settings`, data),
};

export const warehouseApi = {
  list: (params?: { includeInactive?: boolean }) => apiClient.get('/warehouses', params),
  get: (id: string) => apiClient.get(`/warehouses/${id}`),
  summary: (id: string) => apiClient.get(`/warehouses/${id}/summary`),
  locations: (id: string) => apiClient.get(`/warehouses/${id}/locations`),
  create: (data: unknown) => apiClient.post('/warehouses', data),
  update: (id: string, data: unknown) => apiClient.patch(`/warehouses/${id}`, data),
  /** Transactional promotion to the single default; the API refuses inactive warehouses. */
  setDefault: (id: string) => apiClient.post(`/warehouses/${id}/set-default`, {}),
  activate: (id: string) => apiClient.post(`/warehouses/${id}/activate`, {}),
  deactivate: (id: string) => apiClient.post(`/warehouses/${id}/deactivate`, {}),
  getDefault: () => apiClient.get('/warehouses/default'),
  createLocation: (id: string, data: unknown) => apiClient.post(`/warehouses/${id}/locations`, data),
};

export const reviewsApi = {
  listPending: () => apiClient.get('/reviews/pending'),
  moderate: (id: string, status: 'approved' | 'rejected') =>
    apiClient.patch(`/reviews/${id}`, { status }),
};

export const bannersApi = {
  list: (params?: PaginatedParams) => apiClient.get('/banners', params),
  create: (data: unknown) => apiClient.post('/banners', data),
  update: (id: string, data: unknown) => apiClient.patch(`/banners/${id}`, data),
  delete: (id: string) => apiClient.delete(`/banners/${id}`),
};

export const bannerSlotsApi = {
  list: (params?: { q?: string }) => apiClient.get('/banner-slots', params),
  get: (id: string) => apiClient.get(`/banner-slots/${id}`),
  create: (data: unknown) => apiClient.post('/banner-slots', data),
  update: (id: string, data: unknown) => apiClient.patch(`/banner-slots/${id}`, data),
  delete: (id: string) => apiClient.delete(`/banner-slots/${id}`),
  duplicate: (id: string) => apiClient.post(`/banner-slots/${id}/duplicate`, {}),
  createItem: (slotId: string, data: unknown) => apiClient.post(`/banner-slots/${slotId}/items`, data),
  updateItem: (slotId: string, itemId: string, data: unknown) =>
    apiClient.patch(`/banner-slots/${slotId}/items/${itemId}`, data),
  deleteItem: (slotId: string, itemId: string) =>
    apiClient.delete(`/banner-slots/${slotId}/items/${itemId}`),
  reorderItems: (slotId: string, itemIds: string[]) =>
    apiClient.post(`/banner-slots/${slotId}/reorder-items`, { itemIds }),
};

export const collectionsApi = {
  list: (params?: PaginatedParams) => {
    const limit = clampAdminListLimit(
      typeof params?.limit === 'number' ? params.limit : params?.limit != null ? Number(params.limit) : undefined,
    );
    return apiClient.get('/collections', { ...params, limit }).then((res) => ({
      ...res,
      data: normalizeAdminCollectionList(res.data),
    }));
  },
  create: (data: unknown) => apiClient.post('/collections', data),
  update: (id: string, data: unknown) => apiClient.put(`/collections/${id}`, data),
  delete: (id: string) => apiClient.delete(`/collections/${id}`),
  /** Current curated membership — the picker must start from this, not from empty. */
  getProducts: (id: string) =>
    apiClient.get<Array<{ productId: string; sortOrder: number }>>(`/collections/${id}/products`),
  setProducts: (id: string, products: Array<{ productId: string; sortOrder: number }>) =>
    apiClient.post(`/collections/${id}/products`, { products }),
};

export const discoveryApi = {
  list: (params?: { type?: string }) => apiClient.get('/discovery-dimensions', params),
  update: (id: string, data: unknown) => apiClient.patch(`/discovery-dimensions/${id}`, data),
  setProducts: (id: string, products: Array<{ productId: string; sortOrder: number }>) =>
    apiClient.post(`/discovery-dimensions/${id}/products`, { products }),
  getProductMemberships: (productId: string) =>
    apiClient.get(`/discovery-dimensions/product/${productId}/memberships`),
  setProductMemberships: (productId: string, dimensionIds: string[]) =>
    apiClient.put(`/discovery-dimensions/product/${productId}/memberships`, { dimensionIds }),
};

export const homepageApi = {
  get: () => apiClient.get('/homepage'),
  update: (data: unknown) => apiClient.put('/homepage', data),
  getShopByCategory: () => apiClient.get('/homepage/categories'),
  updateShopByCategory: (data: unknown) => apiClient.put('/homepage/categories', data),
  getHeaderCategoryNavigation: () => apiClient.get('/homepage/header-category-navigation'),
  updateHeaderCategoryNavigation: (data: unknown) => apiClient.put('/homepage/header-category-navigation', data),
  getTrustedBrands: () => apiClient.get('/homepage/trusted-brands'),
  updateTrustedBrands: (data: unknown) => apiClient.put('/homepage/trusted-brands', data),
  getChooseYourAdventure: () => apiClient.get('/homepage/choose-your-adventure'),
  updateChooseYourAdventure: (data: unknown) => apiClient.put('/homepage/choose-your-adventure', data),
};

export const announcementBarApi = {
  list: () => apiClient.get('/homepage/announcement-bar'),
  create: (data: unknown) => apiClient.post('/homepage/announcement-bar', data),
  update: (id: string, data: unknown) => apiClient.patch(`/homepage/announcement-bar/${id}`, data),
  delete: (id: string) => apiClient.delete(`/homepage/announcement-bar/${id}`),
  reorder: (ids: string[]) => apiClient.put('/homepage/announcement-bar/reorder', { ids }),
};

export const blogsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/blogs', params),
  get: (id: string) => apiClient.get(`/blogs/${id}`),
  create: (data: unknown) => apiClient.post('/blogs', data),
  update: (id: string, data: unknown) => apiClient.patch(`/blogs/${id}`, data),
  delete: (id: string) => apiClient.delete(`/blogs/${id}`),
  /** Idempotent publish — sets isPublished=true, preserves original publishedAt */
  publish: (id: string) => apiClient.post(`/blogs/${id}/publish`),
  /** Idempotent unpublish — sets isPublished=false, clears publishedAt */
  unpublish: (id: string) => apiClient.post(`/blogs/${id}/unpublish`),
};

export const cmsExperienceApi = {
  getOverview: () => apiClient.get('/cms/overview'),
  listPages: (params?: PaginatedParams & { type?: string; status?: string }) =>
    apiClient.get('/cms/pages', params),
  getPage: (id: string) => apiClient.get(`/cms/pages/${id}`),
  createPage: (data: unknown) => apiClient.post('/cms/pages', data),
  updatePage: (id: string, data: unknown) => apiClient.patch(`/cms/pages/${id}`, data),
  deletePage: (id: string) => apiClient.delete(`/cms/pages/${id}`),
  publishPage: (id: string) => apiClient.post(`/cms/pages/${id}/publish`),
  unpublishPage: (id: string) => apiClient.post(`/cms/pages/${id}/unpublish`),
  submitReview: (id: string) => apiClient.post(`/cms/pages/${id}/submit-review`),
  listVersions: (id: string) => apiClient.get(`/cms/pages/${id}/versions`),
  restoreVersion: (id: string, version: number) =>
    apiClient.post(`/cms/pages/${id}/versions/${version}/restore`),
  previewPage: (id: string) => apiClient.get(`/cms/pages/${id}/preview`),
  saveBlocks: (id: string, blocks: unknown[]) =>
    apiClient.put(`/cms/pages/${id}/blocks`, { blocks }),
  addBlock: (id: string, block: unknown) => apiClient.post(`/cms/pages/${id}/blocks`, block),
  removeBlock: (id: string, blockId: string) =>
    apiClient.delete(`/cms/pages/${id}/blocks/${blockId}`),
  listComponents: () => apiClient.get('/cms/components'),
  listTemplates: () => apiClient.get('/cms/templates'),
  listMenus: () => apiClient.get('/cms/menus'),
  getMenu: (id: string) => apiClient.get(`/cms/menus/${id}`),
  createMenu: (data: unknown) => apiClient.post('/cms/menus', data),
  updateMenu: (id: string, data: unknown) => apiClient.patch(`/cms/menus/${id}`, data),
  deleteMenu: (id: string) => apiClient.delete(`/cms/menus/${id}`),
  replaceMenuItems: (id: string, items: unknown[]) =>
    apiClient.put(`/cms/menus/${id}/items`, { items }),
  listWidgets: () => apiClient.get('/cms/widgets'),
  createWidget: (data: unknown) => apiClient.post('/cms/widgets', data),
  updateWidget: (id: string, data: unknown) => apiClient.patch(`/cms/widgets/${id}`, data),
  deleteWidget: (id: string) => apiClient.delete(`/cms/widgets/${id}`),
  listFaqs: (params?: { q?: string }) => apiClient.get('/cms/faqs', params),
  createFaq: (data: unknown) => apiClient.post('/cms/faqs', data),
  updateFaq: (id: string, data: unknown) => apiClient.patch(`/cms/faqs/${id}`, data),
  deleteFaq: (id: string) => apiClient.delete(`/cms/faqs/${id}`),
  // `opts` carries TanStack Query's AbortSignal so superseded search requests
  // are cancelled rather than left to complete unseen.
  listPolicies: (params?: { q?: string; type?: string }, opts?: { signal?: AbortSignal }) =>
    apiClient.get('/cms/policies', params, opts),
  getPolicy: (id: string, opts?: { signal?: AbortSignal }) =>
    apiClient.get(`/cms/policies/${id}`, undefined, opts),
  createPolicy: (data: unknown) => apiClient.post('/cms/policies', data),
  updatePolicy: (id: string, data: unknown) => apiClient.patch(`/cms/policies/${id}`, data),
  publishPolicy: (id: string) => apiClient.post(`/cms/policies/${id}/publish`, {}),
  unpublishPolicy: (id: string) => apiClient.post(`/cms/policies/${id}/unpublish`, {}),
  deletePolicy: (id: string) => apiClient.delete(`/cms/policies/${id}`),
  getSiteChrome: () => apiClient.get('/cms/site-chrome'),
  updateSiteChrome: (data: unknown) => apiClient.put('/cms/site-chrome', data),
  // 14.4–14.6
  createTemplate: (data: unknown) => apiClient.post('/cms/templates', data),
  createPageFromTemplate: (templateId: string, data?: unknown) =>
    apiClient.post(`/cms/templates/${templateId}/create-page`, data ?? {}),
  listSegments: () => apiClient.get('/cms/segments'),
  schedulePage: (id: string, scheduledAt: string) =>
    apiClient.post(`/cms/pages/${id}/schedule`, { scheduledAt }),
  processScheduled: () => apiClient.post('/cms/pages/process-scheduled'),
  aiLanding: (data: unknown) => apiClient.post('/cms/ai/landing', data),
  aiBlog: (data: unknown) => apiClient.post('/cms/ai/blog', data),
  aiFaqs: (data: unknown) => apiClient.post('/cms/ai/faqs', data),
  listLocales: () => apiClient.get('/cms/locales'),
  listTranslations: (pageId: string) => apiClient.get(`/cms/pages/${pageId}/translations`),
  upsertTranslation: (pageId: string, locale: string, data: unknown) =>
    apiClient.put(`/cms/pages/${pageId}/translations/${locale}`, data),
  publishTranslation: (pageId: string, locale: string) =>
    apiClient.post(`/cms/pages/${pageId}/translations/${locale}/publish`),
  aiTranslate: (pageId: string, locale: string) =>
    apiClient.post(`/cms/pages/${pageId}/translations/${locale}/ai`),
  hreflang: (pageId: string) => apiClient.get(`/cms/pages/${pageId}/hreflang`),
  createPreviewToken: (pageId: string, data?: unknown) =>
    apiClient.post(`/cms/pages/${pageId}/preview-token`, data ?? {}),
  listPreviewTokens: (pageId: string) => apiClient.get(`/cms/pages/${pageId}/preview-tokens`),
  analytics: (days?: number) => apiClient.get('/cms/analytics', days ? { days } : undefined),
  audit: (params?: { entityType?: string; entityId?: string; limit?: number }) =>
    apiClient.get('/cms/audit', params),
};

export const notificationsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/notifications', params),
  send: (data: unknown) => apiClient.post('/notifications/broadcast', data),
};

export const supportApi = {
  list: (params?: PaginatedParams) => apiClient.get('/support/tickets', params),
  update: (id: string, data: unknown) => apiClient.patch(`/support/tickets/${id}`, data),
};

export const seoApi = {
  // Metadata (apiClient already prefixes /admin → /v1/admin/seo/...)
  getMetadata: (path: string) => apiClient.get('/seo/metadata', { path }),
  listMetadata: (page = 1, limit = 50) => apiClient.get('/seo/metadata/list', { page, limit }),
  upsertMetadata: (data: unknown) => apiClient.post('/seo/metadata', data),
  upsertEntityMetadata: (data: unknown) => apiClient.post('/seo/metadata/entity', data),
  deleteMetadata: (id: string) => apiClient.delete(`/seo/metadata/${id}`),

  // Templates
  listTemplates: () => apiClient.get('/seo/templates'),
  getTemplate: (entityType: string) => apiClient.get(`/seo/templates/${entityType}`),
  upsertTemplate: (data: unknown) => apiClient.post('/seo/templates', data),

  // Redirects
  listRedirects: (page = 1, limit = 100) => apiClient.get('/seo/redirects', { page, limit }),
  createRedirect: (data: unknown) => apiClient.post('/seo/redirects', data),
  updateRedirect: (id: string, data: unknown) => apiClient.patch(`/seo/redirects/${id}`, data),
  deleteRedirect: (id: string) => apiClient.delete(`/seo/redirects/${id}`),

  // Slug
  generateSlug: (input: string) => apiClient.get('/seo/slug/generate', { input }),
  validateSlug: (slug: string) => apiClient.get('/seo/slug/validate', { slug }),
  getSlugHistory: (entityType: string, entityId: string) =>
    apiClient.get(`/seo/slug/history/${entityType}/${entityId}`),
  onSlugChange: (data: unknown) => apiClient.post('/seo/slug/change', data),

  // Schemas
  getOrgSchema: () => apiClient.get('/seo/schemas/organization'),
  getWebsiteSchema: () => apiClient.get('/seo/schemas/website'),
  previewProductSchema: (data: unknown) => apiClient.post('/seo/schemas/product', data),
  previewCollectionSchema: (data: unknown) => apiClient.post('/seo/schemas/collection', data),
  previewArticleSchema: (data: unknown) => apiClient.post('/seo/schemas/article', data),

  // Audit
  auditEntity: (data: unknown) => apiClient.post('/seo/audit', data),
  listAudits: (entityType?: string, page = 1, limit = 50) =>
    apiClient.get('/seo/audit/list', { ...(entityType && { entityType }), page, limit }),
  getAudit: (entityType: string, entityId: string) =>
    apiClient.get(`/seo/audit/${entityType}/${entityId}`),

  // Scores
  getLowScores: (threshold = 50, limit = 50) =>
    apiClient.get('/seo/scores/low', { threshold, limit }),
  getScore: (entityType: string, entityId: string) =>
    apiClient.get(`/seo/scores/${entityType}/${entityId}`),

  // FAQs
  listFaqs: (entityType: string, entityId: string) =>
    apiClient.get(`/seo/faqs/${entityType}/${entityId}`),
  addFaq: (data: unknown) => apiClient.post('/seo/faqs', data),
  updateFaq: (id: string, data: unknown) => apiClient.patch(`/seo/faqs/${id}`, data),
  deleteFaq: (id: string) => apiClient.delete(`/seo/faqs/${id}`),
  bulkFaqs: (items: unknown[]) => apiClient.post('/seo/faqs/bulk', { items }),

  // Keywords
  listKeywords: (entityType: string, entityId: string) =>
    apiClient.get(`/seo/keywords/${entityType}/${entityId}`),
  addKeyword: (data: unknown) => apiClient.post('/seo/keywords', data),
  deleteKeyword: (id: string) => apiClient.delete(`/seo/keywords/${id}`),

  // Internal Links
  listLinks: (entityType: string, entityId: string) =>
    apiClient.get(`/seo/links/${entityType}/${entityId}`),
  addLink: (data: unknown) => apiClient.post('/seo/links', data),

  // Sitemap
  processSitemap: () => apiClient.post('/seo/sitemap/process'),

  // Dashboard
  getDashboard: () => apiClient.get('/seo/dashboard'),
  getControlCenter: () => apiClient.get('/seo/control-center'),
  getHealth: () => apiClient.get('/seo/health'),
  searchEntities: (type: string, q?: string) => apiClient.get('/seo/entities', { type, ...(q ? { q } : {}), limit: 12 }),
  getGoogle: () => apiClient.get('/seo/google'),
  syncGoogle: () => apiClient.post('/seo/google/sync', {}),
  runHealth: () => apiClient.post('/seo/health/run', {}),
  getProductQuality: (params?: Record<string, unknown>) => apiClient.get('/seo/product-quality', params as PaginatedParams),

  // AI generation
  generate: (data: unknown) => apiClient.post('/ai/seo/generate', data),
};

export const searchPlatformApi = {
  getAnalytics: () => apiClient.get('/search/analytics'),
  getHealth: () => apiClient.get('/search/health'),
  getIndexStatus: () => apiClient.get('/search/index-status'),
  listJobs: () => apiClient.get('/search/jobs'),
  reindexAll: () => apiClient.post('/search/reindex'),
  reindexIndex: (indexName: string) => apiClient.post(`/search/reindex/${indexName}`),
  listSynonyms: () => apiClient.get('/search/synonyms'),
  upsertSynonym: (data: { term: string; synonyms: string[] }) => apiClient.post('/search/synonyms', data),
  deleteSynonym: (id: string) => apiClient.delete(`/search/synonyms/${id}`),
  listStopWords: () => apiClient.get('/search/stop-words'),
  addStopWord: (word: string) => apiClient.post('/search/stop-words', { word }),
  deleteStopWord: (id: string) => apiClient.delete(`/search/stop-words/${id}`),
  listRules: () => apiClient.get('/search/rules'),
  createRule: (data: unknown) => apiClient.post('/search/rules', data),
  updateRule: (id: string, data: unknown) => apiClient.patch(`/search/rules/${id}`, data),
  deleteRule: (id: string) => apiClient.delete(`/search/rules/${id}`),
};

export const marketingApi = {
  getOverview: () => apiClient.get('/marketing/overview'),
  listCoupons: (params?: PaginatedParams) => apiClient.get('/marketing/coupons', params),
  getCoupon: (id: string) => apiClient.get(`/marketing/coupons/${id}`),
  createCoupon: (data: unknown) => apiClient.post('/marketing/coupons', data),
  updateCoupon: (id: string, data: unknown) => apiClient.patch(`/marketing/coupons/${id}`, data),
  deleteCoupon: (id: string) => apiClient.delete(`/marketing/coupons/${id}`),
  listPromotions: (params?: PaginatedParams) => apiClient.get('/marketing/promotions', params),
  getPromotion: (id: string) => apiClient.get(`/marketing/promotions/${id}`),
  createPromotion: (data: unknown) => apiClient.post('/marketing/promotions', data),
  updatePromotion: (id: string, data: unknown) => apiClient.patch(`/marketing/promotions/${id}`, data),
  deletePromotion: (id: string) => apiClient.delete(`/marketing/promotions/${id}`),
  getAnalytics: (days?: number) => apiClient.get('/marketing/analytics/dashboard', { days }),
  getRoi: (days?: number) => apiClient.get('/marketing/analytics/roi', { days }),
  listSegments: () => apiClient.get('/marketing/segments'),
  listAutomations: () => apiClient.get('/marketing/automation'),
  listAbTests: () => apiClient.get('/marketing/ab-tests'),
  getAbTest: (slug: string) => apiClient.get(`/marketing/ab-tests/${slug}`),
  getAbTestWinner: (slug: string) => apiClient.get(`/marketing/ab-tests/${slug}/winner`),
  aiCampaign: (data: unknown) => apiClient.post('/marketing/ai/campaign', data),
  aiSegments: (data: unknown) => apiClient.post('/marketing/ai/segments', data),
  aiOffers: (data: unknown) => apiClient.post('/marketing/ai/offers', data),
  aiCopy: (data: unknown) => apiClient.post('/marketing/ai/copy', data),
  aiEmail: (data: unknown) => apiClient.post('/marketing/ai/email', data),
};

export const reportsApi = {
  getSummary: (range?: string) => apiClient.get('/reports/summary', { range }),
};

export const analyticsPlatformApi = {
  overview: (days?: number) => apiClient.get('/analytics/overview', days ? { days } : undefined),
  events: (params?: { limit?: number; eventName?: string; sourceModule?: string }) =>
    apiClient.get('/analytics/events', params),
  metrics: () => apiClient.get('/analytics/metrics'),
  catalog: () => apiClient.get('/analytics/catalog'),
  dashboards: () => apiClient.get('/analytics/dashboards'),
  dashboard: (slug: string, days?: number) =>
    apiClient.get(`/analytics/dashboards/${slug}`, days ? { days } : undefined),
  reports: () => apiClient.get('/analytics/reports'),
  runReport: (idOrSlug: string, body?: Record<string, unknown>) =>
    apiClient.post(`/analytics/reports/${idOrSlug}/run`, body ?? {}),
  savedReports: () => apiClient.get('/analytics/saved-reports'),
  saveReport: (data: Record<string, unknown>) => apiClient.post('/analytics/saved-reports', data),
  scheduledReports: () => apiClient.get('/analytics/scheduled-reports'),
  createSchedule: (data: Record<string, unknown>) => apiClient.post('/analytics/scheduled-reports', data),
  exports: () => apiClient.get('/analytics/export'),
  createExport: (data: Record<string, unknown>) => apiClient.post('/analytics/export', data),
  forecasts: () => apiClient.get('/analytics/forecast'),
  latestForecast: (type: string) => apiClient.get(`/analytics/forecast/latest/${type}`),
  generateForecast: (data: Record<string, unknown>) => apiClient.post('/analytics/forecast', data),
  rollup: (date?: string) => apiClient.post('/analytics/rollup', date ? { date } : {}),
  insights: () => apiClient.get('/analytics/insights'),
  generateInsight: (data: Record<string, unknown>) => apiClient.post('/analytics/insights', data),
  insightFeedback: (id: string, data: Record<string, unknown>) =>
    apiClient.post(`/analytics/insights/${id}/feedback`, data),
  alertRules: (activeOnly?: boolean) =>
    apiClient.get('/analytics/alerts/rules', activeOnly ? { activeOnly: true } : undefined),
  alerts: (status?: string) => apiClient.get('/analytics/alerts', status ? { status } : undefined),
  acknowledgeAlert: (id: string) => apiClient.post(`/analytics/alerts/${id}/acknowledge`, {}),
  resolveAlert: (id: string) => apiClient.post(`/analytics/alerts/${id}/resolve`, {}),
  evaluateAlerts: () => apiClient.post('/analytics/alerts/evaluate', {}),
  performance: () => apiClient.get('/analytics/performance'),
  runAggregate: (days?: number) => apiClient.post('/analytics/aggregate', days ? { days } : {}),
};

export const settingsApi = {
  get: () => apiClient.get('/settings'),
  update: (data: unknown) => apiClient.post('/settings', data),
};

export const featureFlagsApi = {
  /** Public GET /v1/feature-flags (not under /admin). */
  list: async () => {
    const base = getAdminApiBase();
    const res = await fetch(`${base}/feature-flags`, { credentials: 'include' });
    if (!res.ok) throw new ApiError('Failed to load feature flags', 'FEATURE_FLAGS', res.status);
    return (await res.json()) as { success: boolean; data: unknown };
  },
  /** Admin POST /v1/admin/feature-flags */
  upsert: (data: unknown) => apiClient.post('/feature-flags', data),
};

export const rolesApi = {
  list: (params?: PaginatedParams) => apiClient.get('/rbac/roles', params),
  create: (data: unknown) => apiClient.post('/rbac/roles', data),
  update: (id: string, data: unknown) => apiClient.patch(`/rbac/roles/${id}`, data),
  delete: (id: string) => apiClient.delete(`/rbac/roles/${id}`),
  permissions: (roleId: string) => apiClient.get(`/rbac/roles/${roleId}/permissions`),
  assignPermission: (roleId: string, permissionId: string) =>
    apiClient.post('/rbac/role-permissions', { roleId, permissionId }),
};

/**
 * Legacy admin listing, kept for the roles screen's role→admin count.
 *
 * Creation and updates are NOT here any more. An administrator is created by
 * invitation (`POST /v1/admin/admins/invite`) so that nobody ever chooses or
 * learns another administrator's password, and role/status changes require
 * step-up re-authentication. See `lib/api/admins.ts`.
 */
export const adminsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/rbac/admins', params),
};

export const auditLogsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/audit-logs', params),
  exportCsv: (params?: PaginatedParams) => {
    const base = getAdminApiBase();
    const qs = new URLSearchParams(params as Record<string, string>).toString();
    return `${base}/admin/audit-logs/export${qs ? `?${qs}` : ''}`;
  },
};

function guessImageMime(filename: string): string | null {
  const ext = filename.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'avif':
      return 'image/avif';
    case 'svg':
      return 'image/svg+xml';
    default:
      return null;
  }
}

export const mediaApi = {
  list: (params?: Record<string, string | number | boolean | undefined>) =>
    apiClient.get<{ items: MediaAssetItem[]; total: number; page: number; limit: number }>('/media', params),
  get: (id: string) => apiClient.get<MediaAssetItem>(`/media/${id}`),
  presign: (input: { filename: string; contentType: string; size: number; folderId?: string }) =>
    apiClient.post('/media/presign', input),
  commit: (input: {
    key: string;
    publicUrl: string;
    filename: string;
    contentType: string;
    size: number;
    folderId?: string;
    sha256?: string;
  }) => apiClient.post('/media/commit', input),
  /**
   * Multipart upload straight to Railway (not via Vercel proxy).
   * Avoids HTTP 413 from serverless ~4.5MB body limits; still avoids browser→R2 CORS.
   */
  upload: async (file: File, opts?: { folderId?: string; sha256?: string }) => {
    const API_BASE = getAdminMediaUploadBase();
    const form = new FormData();
    // Some browsers leave file.type empty; hint MIME so multer/API validation succeed.
    const typed =
      file.type && file.type !== 'application/octet-stream'
        ? file
        : new File([file], file.name, {
            type: guessImageMime(file.name) ?? 'image/jpeg',
            lastModified: file.lastModified,
          });
    form.append('file', typed);
    if (opts?.folderId) form.append('folderId', opts.folderId);
    if (opts?.sha256) form.append('sha256', opts.sha256);
    const requestId = createRequestId();
    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const uploadUrl = `${API_BASE}/admin/media/upload`;
    const elapsed = () =>
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);

    const token = getAdminAccessToken();
    const headers: HeadersInit = {
      'X-Requested-With': 'XMLHttpRequest',
      'X-Request-Id': requestId,
    };
    if (token) (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
    if (typeof document !== 'undefined') {
      const csrf = document.cookie.match(/(?:^|; )csrf_token=([^;]*)/)?.[1];
      if (csrf) {
        (headers as Record<string, string>)['X-CSRF-Token'] = decodeURIComponent(csrf);
      }
    }
    let res: Response;
    try {
      res = await fetch(uploadUrl, {
        method: 'POST',
        headers,
        // Include cookies so admin_refresh_token (domain=.khilonajunction.com) reaches Railway.
        // CORS allows admin.khilonajunction.com with credentials:true.
        credentials: 'include',
        body: form,
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Network error';
      logApiRequest({
        url: uploadUrl,
        method: 'POST',
        durationMs: elapsed(),
        requestId,
        error: detail,
        level: 'error',
      });
      throw new ApiError(
        `Cannot reach API at ${API_BASE} (${detail}). Check NEXT_PUBLIC_API_URL / Railway API health.`,
        'NETWORK_ERROR',
        0,
      );
    }
    const json = await res.json().catch(() => null);
    logApiRequest({
      url: uploadUrl,
      method: 'POST',
      status: res.status,
      durationMs: elapsed(),
      requestId,
      // Only the server's own safe message — never the token or the file bytes.
      error: !res.ok || !json?.success ? (json?.error?.message ?? `HTTP ${res.status}`) : undefined,
    });
    if (!res.ok || !json?.success) {
      const fallback =
        res.status === 413
          ? 'File is too large for upload. Use a PNG/WebP under ~40MB (recommended 1000×1000).'
          : res.status === 404
            ? `Upload failed (404) at ${API_BASE}/admin/media/upload. Set NEXT_PUBLIC_API_URL to a real API URL (e.g. https://api.khilonajunction.com/v1), not a placeholder.`
            : `Upload failed (${res.status}) at ${API_BASE}`;
      throw new ApiError(
        json?.error?.message ?? fallback,
        json?.error?.code ?? (res.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'UPLOAD_FAILED'),
        res.status,
        json?.error?.details,
      );
    }
    return json;
  },
  update: (id: string, patch: Record<string, unknown>) => apiClient.patch(`/media/${id}`, patch),
  rename: (id: string, filename: string) => apiClient.patch(`/media/${id}`, { filename }),
  trash: (id: string) => apiClient.delete(`/media/${id}`),
  permanentDelete: (id: string) => apiClient.delete(`/media/${id}/permanent`),
  restore: (id: string) => apiClient.post(`/media/${id}/restore`),
  copy: (id: string) => apiClient.post(`/media/${id}/copy`),
  bulkTrash: (ids: string[]) => apiClient.post('/media/bulk/trash', { ids }),
  bulkRestore: (ids: string[]) => apiClient.post('/media/bulk/restore', { ids }),
  bulkMove: (ids: string[], folderId?: string | null) => apiClient.post('/media/bulk/move', { ids, folderId }),
  bulkTag: (ids: string[], tags: string[]) => apiClient.post('/media/bulk/tag', { ids, tags }),
  getVersions: (id: string) => apiClient.get(`/media/${id}/versions`),
  restoreVersion: (id: string, versionId: string) => apiClient.post(`/media/${id}/versions/${versionId}/restore`),
  getUsages: (id: string) => apiClient.get(`/media/${id}/usages`),
  registerUsage: (id: string, input: { entityType: string; entityId: string; field: string }) =>
    apiClient.post(`/media/${id}/usages`, input),
  generateAi: (id: string, fields: string[]) => apiClient.post(`/media/${id}/ai/generate`, { fields }),
  applyAi: (id: string, suggestion: Record<string, unknown>) => apiClient.post(`/media/${id}/ai/apply`, { suggestion }),
  getDuplicates: (limit?: number) => apiClient.get('/media/duplicates', { limit }),
  resolveDuplicates: (action: string, phash: string) => apiClient.post('/media/duplicates/resolve', { action, phash }),
  getStorageAnalytics: () => apiClient.get('/media/analytics/storage'),
  listFolders: (parentId?: string) => apiClient.get('/media/folders', parentId ? { parentId } : undefined),
  createFolder: (input: Record<string, unknown>) => apiClient.post('/media/folders', input),
  updateFolder: (id: string, patch: Record<string, unknown>) => apiClient.patch(`/media/folders/${id}`, patch),
  deleteFolder: (id: string) => apiClient.delete(`/media/folders/${id}`),
  listCollections: (q?: string) => apiClient.get('/media/collections', q ? { q } : undefined),
  createCollection: (input: Record<string, unknown>) => apiClient.post('/media/collections', input),
  updateCollection: (id: string, patch: Record<string, unknown>) => apiClient.patch(`/media/collections/${id}`, patch),
  deleteCollection: (id: string) => apiClient.delete(`/media/collections/${id}`),
  addToCollection: (collectionId: string, assetIds: string[]) =>
    apiClient.post(`/media/collections/${collectionId}/assets`, { assetIds }),
  listTags: (q?: string) => apiClient.get('/media/tags', q ? { q } : undefined),
  delete: (id: string) => apiClient.delete(`/media/${id}`),
};

export const cxApi = {
  getOverview: (days?: number) => apiClient.get('/cx/overview', days ? { days } : undefined),
  getAnalytics: (days?: number) => apiClient.get('/cx/analytics', days ? { days } : undefined),
  listEvents: (params?: { limit?: number; eventType?: string }) =>
    apiClient.get('/cx/events', params),
  listRules: () => apiClient.get('/cx/rules'),
  upsertRule: (data: Record<string, unknown>) => apiClient.post('/cx/rules', data),
  listSmartCollections: () => apiClient.get('/cx/smart-collections'),
  giftFinder: (days?: number) => apiClient.get('/cx/gift-finder', days ? { days } : undefined),
};

export const performanceApi = {
  overview: () => apiClient.get('/performance/overview'),
  cache: () => apiClient.get('/performance/cache'),
  invalidateCache: (namespace: string) =>
    apiClient.post(`/performance/cache/invalidate/${namespace}`, {}),
  invalidateAllCache: () => apiClient.post('/performance/cache/invalidate-all', {}),
  queues: () => apiClient.get('/performance/queues'),
  jobs: () => apiClient.get('/performance/jobs'),
  observability: () => apiClient.get('/performance/observability'),
  clearErrors: () => apiClient.post('/performance/observability/clear-errors', {}),
  capacity: () => apiClient.get('/performance/capacity'),
  loadTest: (data: { scenario: string; concurrency?: number; iterations?: number }) =>
    apiClient.post('/performance/load-test', data),
  dlq: (limit?: number) => apiClient.get('/performance/dlq', limit ? { limit } : undefined),
  failedJobs: (name: string, limit?: number) =>
    apiClient.get(`/performance/queues/${name}/failed`, limit ? { limit } : undefined),
  retryJob: (name: string, jobId: string) =>
    apiClient.post(`/performance/queues/${name}/retry/${jobId}`, {}),
  retryAllFailed: (name: string, limit?: number) =>
    apiClient.post(`/performance/queues/${name}/retry-all${limit ? `?limit=${limit}` : ''}`, {}),
  removeFailedJob: (name: string, jobId: string) =>
    apiClient.delete(`/performance/queues/${name}/failed/${jobId}`),
  pauseQueue: (name: string) => apiClient.post(`/performance/queues/${name}/pause`, {}),
  resumeQueue: (name: string) => apiClient.post(`/performance/queues/${name}/resume`, {}),
  metrics: (days?: number) => apiClient.get('/performance/metrics', days ? { days } : undefined),
  topRoutes: () => apiClient.get('/performance/metrics/routes'),
  health: () => apiClient.get('/performance/health'),
  rateLimits: () => apiClient.get('/performance/rate-limits'),
  upsertRateLimit: (data: Record<string, unknown>) =>
    apiClient.post('/performance/rate-limits', data),
  benchmarks: () => apiClient.get('/performance/benchmark'),
  runBenchmark: (data: { type: string; target?: string }) =>
    apiClient.post('/performance/benchmark', data),
  analytics: (days?: number) =>
    apiClient.get('/performance/analytics', days ? { days } : undefined),
  budgets: () => apiClient.get('/performance/budgets'),
};

export const securityApi = {
  overview: () => apiClient.get('/security/overview'),
  sessionsCustomer: (userId: string) => apiClient.get(`/security/sessions/customer/${userId}`),
  sessionsAdmin: (adminId: string) => apiClient.get(`/security/sessions/admin/${adminId}`),
  revokeCustomerSession: (userId: string, sessionId: string) =>
    apiClient.post(`/security/sessions/customer/${userId}/${sessionId}/revoke`, {}),
  forceLogoutCustomer: (userId: string) =>
    apiClient.post(`/security/sessions/customer/${userId}/force-logout`, {}),
  permissions: () => apiClient.get('/security/permissions'),
  roles: () => apiClient.get('/security/roles'),
  policies: () => apiClient.get('/security/policies'),
  updatePolicy: (slug: string, data: { config: Record<string, unknown>; isActive?: boolean }) =>
    apiClient.patch(`/security/policies/${slug}`, data),
  audit: (params?: { eventType?: string; severity?: string; limit?: number }) =>
    apiClient.get('/security/audit', params),
  fraud: (status?: string) => apiClient.get('/security/fraud', status ? { status } : undefined),
  evaluateFraud: (data: Record<string, unknown>) => apiClient.post('/security/fraud/evaluate', data),
  resolveFraud: (id: string) => apiClient.post(`/security/fraud/${id}/resolve`, {}),
  compliance: () => apiClient.get('/security/compliance'),
  dataRequests: (status?: string) =>
    apiClient.get('/security/compliance/data-requests', status ? { status } : undefined),
  processDataRequest: (id: string, data: { status: 'completed' | 'rejected'; notes?: string }) =>
    apiClient.post(`/security/compliance/data-requests/${id}/process`, data),
  threats: (status?: string) => apiClient.get('/security/threats', status ? { status } : undefined),
  acknowledgeThreat: (id: string) => apiClient.post(`/security/threats/${id}/acknowledge`, {}),
  scanThreats: () => apiClient.post('/security/threats/scan', {}),
  abacPolicies: () => apiClient.get('/security/abac/policies'),
  secrets: () => apiClient.get('/security/secrets'),
  putSecret: (data: { keyName: string; value: string; description?: string }) =>
    apiClient.post('/security/secrets', data),
  alertChannels: () => apiClient.get('/security/alerts/channels'),
  testAlert: (data?: { title?: string; severity?: string }) =>
    apiClient.post('/security/alerts/test', data ?? {}),
  completeExport: (id: string) => apiClient.post(`/security/compliance/data-requests/${id}/export`, {}),
  hardDelete: (id: string) =>
    apiClient.post(`/security/compliance/data-requests/${id}/hard-delete`, {}),
  penTest: () => apiClient.get('/security/pen-test'),
  updatePenTest: (id: string, data: { status: string; notes?: string }) =>
    apiClient.post(`/security/pen-test/${id}`, data),
};

export const qualityApi = {
  dashboard: () => apiClient.get('/quality/dashboard'),
  tests: () => apiClient.get('/quality/tests'),
  reports: (params?: { suiteSlug?: string; limit?: number }) =>
    apiClient.get('/quality/reports', params),
  startRun: (data: { suiteSlug: string; commitSha?: string; branch?: string }) =>
    apiClient.post('/quality/tests/start', data),
  coverage: (scope?: string) =>
    apiClient.get('/quality/coverage', scope ? { scope } : undefined),
  coverageThresholds: () => apiClient.get('/quality/coverage/thresholds'),
  performance: () => apiClient.get('/quality/performance'),
  security: () => apiClient.get('/quality/security'),
  gates: () => apiClient.get('/quality/gates'),
  evaluateGate: (data: {
    checks: Record<string, boolean>;
    commitSha?: string;
    branch?: string;
    blocking?: boolean;
  }) => apiClient.post('/quality/gates/evaluate', data),
  contracts: () => apiClient.get('/quality/contracts'),
  validateContract: (slug: string, payload: Record<string, unknown>) =>
    apiClient.post(`/quality/contracts/${slug}/validate`, { payload }),
  journeys: () => apiClient.get('/quality/journeys'),
  defects: (status?: string) =>
    apiClient.get('/quality/defects', status ? { status } : undefined),
  resolveDefect: (id: string) => apiClient.post(`/quality/defects/${id}/resolve`, {}),
  budgets: () => apiClient.get('/quality/budgets'),
  lighthouseIngest: (data: {
    url: string;
    performance: number;
    accessibility: number;
    bestPractices: number;
    seo: number;
    lcpMs?: number;
    commitSha?: string;
  }) => apiClient.post('/quality/lighthouse', data),
};

export const opsApi = {
  dashboard: () => apiClient.get('/ops/dashboard'),
  environments: () => apiClient.get('/ops/environments'),
  deployments: (params?: { environment?: string; service?: string }) =>
    apiClient.get('/ops/deployments', params),
  rollback: (data: { environment: string; service: string; reason?: string }) =>
    apiClient.post('/ops/deployments/rollback', data),
  backups: (params?: { backupType?: string }) => apiClient.get('/ops/backups', params),
  backupPolicy: () => apiClient.get('/ops/backups/policy'),
  verifyBackup: (id: string, data?: { ok?: boolean; notes?: string }) =>
    apiClient.post(`/ops/backups/${id}/verify`, data ?? {}),
  incidents: (status?: string) =>
    apiClient.get('/ops/incidents', status ? { status } : undefined),
  createIncident: (data: {
    title: string;
    severity?: string;
    service?: string;
    environment?: string;
  }) => apiClient.post('/ops/incidents', data),
  acknowledgeIncident: (id: string) => apiClient.post(`/ops/incidents/${id}/acknowledge`, {}),
  resolveIncident: (id: string, data?: { rootCause?: string; postMortem?: string }) =>
    apiClient.post(`/ops/incidents/${id}/resolve`, data ?? {}),
  alerts: (status?: string) => apiClient.get('/ops/alerts', status ? { status } : undefined),
  alertCatalog: () => apiClient.get('/ops/alerts/catalog'),
  resolveAlert: (id: string) => apiClient.post(`/ops/alerts/${id}/resolve`, {}),
  strategies: () => apiClient.get('/ops/strategies'),
};

// ─── Content Sections & Age Groups ───────────────────────────────────────────

export const contentSectionsApi = {
  list: (params?: { placement?: string; status?: string; q?: string }) =>
    apiClient.get('/content/sections', params),
  get: (id: string) => apiClient.get(`/content/sections/${id}`),
  create: (data: unknown) => apiClient.post('/content/sections', data),
  update: (id: string, data: unknown) => apiClient.patch(`/content/sections/${id}`, data),
  delete: (id: string) => apiClient.delete(`/content/sections/${id}`),
  publish: (id: string) => apiClient.post(`/content/sections/${id}/publish`),
  unpublish: (id: string) => apiClient.post(`/content/sections/${id}/unpublish`),
  duplicate: (id: string) => apiClient.post(`/content/sections/${id}/duplicate`),
  reorder: (ids: string[]) => apiClient.patch('/content/sections/reorder', { ids }),
  listItems: (id: string) => apiClient.get(`/content/sections/${id}/items`),
  addItem: (id: string, data: unknown) => apiClient.post(`/content/sections/${id}/items`, data),
  updateItem: (id: string, itemId: string, data: unknown) =>
    apiClient.patch(`/content/sections/${id}/items/${itemId}`, data),
  deleteItem: (id: string, itemId: string) =>
    apiClient.delete(`/content/sections/${id}/items/${itemId}`),
  reorderItems: (id: string, ids: string[]) =>
    apiClient.patch(`/content/sections/${id}/items/reorder`, { ids }),
};

export const ageGroupsApi = {
  list: () => apiClient.get('/content/age-groups'),
  create: (data: unknown) => apiClient.post('/content/age-groups', data),
  update: (id: string, data: unknown) => apiClient.patch(`/content/age-groups/${id}`, data),
  delete: (id: string) => apiClient.delete(`/content/age-groups/${id}`),
  reorder: (ids: string[]) => apiClient.patch('/content/age-groups/reorder', { ids }),
};

