import type {
  AdminCategoryDetail,
  AdminCategoryListItem,
  MediaAssetItem,
  OrderStatus,
  PaymentStatus,
} from '@repo/types';
import { ApiError, apiClient } from '../api-client';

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
}

export interface OrderDetail extends OrderListItem {
  items: {
    id: string;
    productName: string;
    variantAttributes: Record<string, string>;
    quantity: number;
    unitPrice: string;
    totalPrice: string;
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
  getStats: () => apiClient.get<DashboardStats>('/dashboard/stats'),
};

export const plmApi = {
  dashboard: () => apiClient.get('/plm/dashboard'),
  readinessDashboard: () => apiClient.get('/plm/readiness-dashboard'),
  approvalQueue: (params?: PaginatedParams) => apiClient.get('/plm/approval-queue', params),
  publishingQueue: () => apiClient.get('/plm/publishing-queue'),
  search: (params?: PaginatedParams) => apiClient.get('/plm/products/search', params),
  createDraftProduct: (data: unknown) => apiClient.post('/plm/products', data),
  getDraft: (id: string, step: string) => apiClient.get(`/plm/products/${id}/step/${step}`),
  upsertDraft: (id: string, step: string, data: unknown) => apiClient.patch(`/plm/products/${id}/step/${step}`, data),
  validateStep: (id: string, step: string, data: unknown) => apiClient.post(`/plm/products/${id}/validate/${step}`, data),
  submitApproval: (id: string, data?: unknown) => apiClient.post(`/plm/products/${id}/submit-approval`, data ?? {}),
  approve: (id: string, data?: { notes?: string }) => apiClient.post(`/plm/products/${id}/approve`, data ?? {}),
  requestChanges: (id: string, notes: string) => apiClient.post(`/plm/products/${id}/request-changes`, { notes }),
  reject: (id: string, reason: string) => apiClient.post(`/plm/products/${id}/reject`, { reason }),
  bulkApproval: (data: { productIds: string[]; action: 'approve' | 'reject'; notes?: string }) =>
    apiClient.post('/plm/products/bulk-approval', data),
  publish: (id: string, data?: { override?: boolean }) => apiClient.post(`/plm/products/${id}/publish`, data ?? {}),
  unpublish: (id: string) => apiClient.post(`/plm/products/${id}/unpublish`, {}),
  schedulePublish: (id: string, data: { publishAt: string; unpublishAt?: string }) =>
    apiClient.post(`/plm/products/${id}/schedule-publish`, data),
  previewToken: (id: string) => apiClient.get(`/plm/products/${id}/preview-token`),
  quality: (id: string) => apiClient.get(`/plm/products/${id}/quality`),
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

export const aiApi = {
  generateSeo: (data: unknown) => apiClient.post('/ai/seo/generate', data),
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
  productContent: (data: { productId: string; fields: string[] }) =>
    apiClient.post('/ai/services/product/content', data),
  seoProductMeta: (data: { productId: string; fields: string[] }) =>
    apiClient.post('/ai/services/seo/product-meta', data),
  seoPageMeta: (data: unknown) => apiClient.post('/ai/services/seo/page-meta', data),
  marketingCampaign: (data: unknown) => apiClient.post('/ai/services/marketing/campaign', data),
  marketingEmail: (data: unknown) => apiClient.post('/ai/services/marketing/email', data),
  translate: (data: unknown) => apiClient.post('/ai/services/translation/translate', data),
  translateProduct: (productId: string, data: { field: string; targetLocale: string }) =>
    apiClient.post(`/ai/services/translation/product/${productId}`, data),
  imageProductAlt: (data: unknown) => apiClient.post('/ai/services/image/product-alt', data),
};

export const ordersApi = {
  list: (params?: PaginatedParams) => apiClient.get('/orders', params),
  dashboardSummary: () => apiClient.get('/orders/dashboard/summary'),
  kpis: (range?: string) => apiClient.get('/orders/analytics/kpis', range ? { range } : undefined),
  sla: () => apiClient.get('/orders/analytics/sla'),
  reports: (range?: string) =>
    apiClient.get('/orders/analytics/reports', range ? { range } : undefined),
  get: (id: string) => apiClient.get<OrderDetail>(`/orders/${id}`),
  updateStatus: (id: string, status: OrderStatus | string, notes?: string) =>
    apiClient.patch<OrderDetail>(`/orders/${id}/status`, { status, notes }),
  cancel: (id: string, reason?: string) =>
    apiClient.post<OrderDetail>(`/orders/${id}/cancel`, { reason }),
  bulkStatus: (data: { orderIds: string[]; status: string; notes?: string }) =>
    apiClient.post('/orders/bulk/status', data),
  bulkCancel: (data: { orderIds: string[]; reason?: string }) =>
    apiClient.post('/orders/bulk/cancel', data),
  export: (data: { orderIds?: string[]; filters?: Record<string, string | undefined> }) =>
    apiClient.post<{ csv: string; count: number }>('/orders/export', data),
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
};

export const shippingApi = {
  getShipment: (orderId: string) => apiClient.get(`/shipping/shipments/${orderId}`),
  createShipment: (orderId: string) => apiClient.post(`/shipping/shipments/${orderId}`, {}),
  couriers: (orderId: string) => apiClient.get(`/shipping/shipments/${orderId}/couriers`),
  assignAwb: (orderId: string, courierId: number) =>
    apiClient.post(`/shipping/shipments/${orderId}/awb`, { courierId }),
  generateLabel: (orderId: string) =>
    apiClient.post(`/shipping/shipments/${orderId}/label`, {}),
  tracking: (orderId: string) => apiClient.get(`/shipping/shipments/${orderId}/tracking`),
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
};

export const categoriesApi = {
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
  create: (data: unknown) => apiClient.post('/brands', data),
  update: (id: string, data: unknown) => apiClient.put(`/brands/${id}`, data),
  delete: (id: string) => apiClient.delete(`/brands/${id}`),
};

export const couponsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/coupons', params),
  create: (data: unknown) => apiClient.post('/coupons', data),
  update: (id: string, data: unknown) => apiClient.put(`/coupons/${id}`, data),
  delete: (id: string) => apiClient.delete(`/coupons/${id}`),
};

export const pricingApi = {
  bulkVariantPricing: (items: Array<{ variantId: string; price?: string; compareAtPrice?: string | null; mrp?: string | null; costPrice?: string | null; reason?: string }>) =>
    apiClient.patch('/pricing/variants/bulk', { items }),
  listSchedules: (variantId: string) => apiClient.get(`/pricing/variants/${variantId}/schedules`),
  createSchedule: (variantId: string, data: unknown) => apiClient.post(`/pricing/variants/${variantId}/schedules`, data),
};

export const customersApi = {
  list: (params?: PaginatedParams) => apiClient.get('/customers', params),
};

export const inventoryApi = {
  list: (params?: PaginatedParams & { q?: string; lowStock?: boolean; outOfStock?: boolean }) =>
    apiClient.get('/inventory', params),
  dashboardSummary: () => apiClient.get('/inventory/dashboard/summary'),
  get: (variantId: string) => apiClient.get(`/inventory/${variantId}`),
  history: (variantId: string) => apiClient.get(`/inventory/${variantId}/history`),
  adjust: (variantId: string, change: number, changeType: string, notes?: string) =>
    apiClient.patch(`/inventory/${variantId}`, { change, changeType, notes }),
};

export const warehouseApi = {
  list: (params?: { includeInactive?: boolean }) => apiClient.get('/warehouses', params),
  get: (id: string) => apiClient.get(`/warehouses/${id}`),
  summary: (id: string) => apiClient.get(`/warehouses/${id}/summary`),
  locations: (id: string) => apiClient.get(`/warehouses/${id}/locations`),
  create: (data: unknown) => apiClient.post('/warehouses', data),
  update: (id: string, data: unknown) => apiClient.patch(`/warehouses/${id}`, data),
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

export const collectionsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/collections', params),
  create: (data: unknown) => apiClient.post('/collections', data),
  update: (id: string, data: unknown) => apiClient.put(`/collections/${id}`, data),
  delete: (id: string) => apiClient.delete(`/collections/${id}`),
  setProducts: (id: string, products: Array<{ productId: string; sortOrder: number }>) =>
    apiClient.post(`/collections/${id}/products`, { products }),
};

export const discoveryApi = {
  list: (params?: { type?: string }) => apiClient.get('/discovery-dimensions', params),
  update: (id: string, data: unknown) => apiClient.patch(`/discovery-dimensions/${id}`, data),
  setProducts: (id: string, products: Array<{ productId: string; sortOrder: number }>) =>
    apiClient.post(`/discovery-dimensions/${id}/products`, { products }),
};

export const homepageApi = {
  get: () => apiClient.get('/homepage'),
  update: (data: unknown) => apiClient.put('/homepage', data),
  getShopByCategory: () => apiClient.get('/homepage/categories'),
  updateShopByCategory: (data: unknown) => apiClient.put('/homepage/categories', data),
};

export const blogsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/blogs', params),
  create: (data: unknown) => apiClient.post('/blogs', data),
  update: (id: string, data: unknown) => apiClient.patch(`/blogs/${id}`, data),
  delete: (id: string) => apiClient.delete(`/blogs/${id}`),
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
  getMetadata: (path: string) => apiClient.get('/seo/metadata', { path }),
  upsertMetadata: (data: unknown) => apiClient.post('/seo/metadata', data),
  listRedirects: () => apiClient.get('/seo/redirects'),
  createRedirect: (data: unknown) => apiClient.post('/seo/redirects', data),
  updateRedirect: (id: string, data: unknown) => apiClient.patch(`/seo/redirects/${id}`, data),
};

export const reportsApi = {
  getSummary: (range?: string) => apiClient.get('/reports/summary', { range }),
};

export const settingsApi = {
  get: () => apiClient.get('/settings'),
  update: (data: unknown) => apiClient.put('/settings', data),
};

export const featureFlagsApi = {
  list: async () => {
    const base = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';
    const res = await fetch(`${base}/feature-flags`, { credentials: 'include' });
    const json = await res.json();
    return json;
  },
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

export const adminsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/rbac/admins', params),
  create: (data: unknown) => apiClient.post('/rbac/admins', data),
  update: (id: string, data: unknown) => apiClient.patch(`/rbac/admins/${id}`, data),
};

export const auditLogsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/audit-logs', params),
  exportCsv: (params?: PaginatedParams) => {
    const base = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';
    const qs = new URLSearchParams(params as Record<string, string>).toString();
    return `${base}/admin/audit-logs/export${qs ? `?${qs}` : ''}`;
  },
};

import { getAdminAccessToken } from '../auth-store';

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
  /** Proxied upload via API (avoids browser→R2 CORS). */
  upload: async (file: File, opts?: { folderId?: string; sha256?: string }) => {
    const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';
    const form = new FormData();
    form.append('file', file);
    if (opts?.folderId) form.append('folderId', opts.folderId);
    if (opts?.sha256) form.append('sha256', opts.sha256);
    const token = getAdminAccessToken();
    const headers: HeadersInit = {};
    if (token) (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
    if (typeof document !== 'undefined') {
      const csrf = document.cookie.match(/(?:^|; )csrf_token=([^;]*)/)?.[1];
      if (csrf) {
        (headers as Record<string, string>)['X-CSRF-Token'] = decodeURIComponent(csrf);
        (headers as Record<string, string>)['X-Requested-With'] = 'XMLHttpRequest';
      }
    }
    const res = await fetch(`${API_BASE}/admin/media/upload`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: form,
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json?.error?.message ?? `Upload failed (${res.status})`);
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
