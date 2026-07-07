import type { OrderStatus, PaymentStatus } from '@repo/types';
import { apiClient } from '../api-client';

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
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  totalAmount: string;
  itemCount: number;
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
};

export const ordersApi = {
  list: (params?: PaginatedParams) => apiClient.get<OrderListItem[]>('/orders', params),
  get: (id: string) => apiClient.get<OrderDetail>(`/orders/${id}`),
  updateStatus: (id: string, status: OrderStatus) =>
    apiClient.patch<OrderDetail>(`/orders/${id}/status`, { status }),
};

export const productsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/products', params),
  get: (id: string) => apiClient.get(`/products/${id}`),
  create: (data: unknown) => apiClient.post('/products', data),
  update: (id: string, data: unknown) => apiClient.put(`/products/${id}`, data),
  delete: (id: string) => apiClient.delete(`/products/${id}`),
};

export const categoriesApi = {
  list: (params?: PaginatedParams) => apiClient.get('/categories', params),
  create: (data: unknown) => apiClient.post('/categories', data),
  update: (id: string, data: unknown) => apiClient.put(`/categories/${id}`, data),
  delete: (id: string) => apiClient.delete(`/categories/${id}`),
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
  list: (params?: PaginatedParams) => apiClient.get('/inventory', params),
  get: (variantId: string) => apiClient.get(`/inventory/${variantId}`),
  history: (variantId: string) => apiClient.get(`/inventory/${variantId}/history`),
  adjust: (variantId: string, change: number, changeType: string, notes?: string) =>
    apiClient.patch(`/inventory/${variantId}`, { change, changeType, notes }),
};

export const reviewsApi = {
  listPending: () => apiClient.get('/admin/reviews/pending'),
  moderate: (id: string, status: 'approved' | 'rejected') =>
    apiClient.patch(`/admin/reviews/${id}`, { status }),
};

export const bannersApi = {
  list: (params?: PaginatedParams) => apiClient.get('/banners', params),
  create: (data: unknown) => apiClient.post('/banners', data),
  update: (id: string, data: unknown) => apiClient.put(`/banners/${id}`, data),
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
};

export const blogsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/blogs', params),
  create: (data: unknown) => apiClient.post('/blogs', data),
  update: (id: string, data: unknown) => apiClient.put(`/blogs/${id}`, data),
  delete: (id: string) => apiClient.delete(`/blogs/${id}`),
};

export const notificationsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/notifications', params),
  send: (data: unknown) => apiClient.post('/notifications', data),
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
  list: (params?: PaginatedParams) => apiClient.get('/media', params),
  presign: (input: { filename: string; contentType: string; size: number }) =>
    apiClient.post('/media/presign', input),
  commit: (input: { key: string; publicUrl: string; filename: string; contentType: string; size: number }) =>
    apiClient.post('/media/commit', input),
  rename: (id: string, filename: string) => apiClient.patch(`/media/${id}`, { filename }),
  delete: (id: string) => apiClient.delete(`/media/${id}`),
};
