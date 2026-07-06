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

export const customersApi = {
  list: (params?: PaginatedParams) => apiClient.get('/customers', params),
};

export const inventoryApi = {
  list: (params?: PaginatedParams) => apiClient.get('/inventory', params),
  adjust: (variantId: string, quantity: number, reason: string) =>
    apiClient.post('/inventory/adjust', { variantId, quantity, reason }),
};

export const reviewsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/reviews', params),
  approve: (id: string) => apiClient.patch(`/reviews/${id}/approve`),
  reject: (id: string) => apiClient.patch(`/reviews/${id}/reject`),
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
  get: () => apiClient.get('/seo'),
  update: (data: unknown) => apiClient.put('/seo', data),
};

export const reportsApi = {
  getSummary: (range?: string) => apiClient.get('/reports/summary', { range }),
};

export const settingsApi = {
  get: () => apiClient.get('/settings'),
  update: (data: unknown) => apiClient.put('/settings', data),
};

export const rolesApi = {
  list: (params?: PaginatedParams) => apiClient.get('/roles', params),
  create: (data: unknown) => apiClient.post('/roles', data),
  update: (id: string, data: unknown) => apiClient.put(`/roles/${id}`, data),
  delete: (id: string) => apiClient.delete(`/roles/${id}`),
};

export const adminsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/admins', params),
  create: (data: unknown) => apiClient.post('/admins', data),
  update: (id: string, data: unknown) => apiClient.put(`/admins/${id}`, data),
  delete: (id: string) => apiClient.delete(`/admins/${id}`),
};

export const auditLogsApi = {
  list: (params?: PaginatedParams) => apiClient.get('/audit-logs', params),
};

export const mediaApi = {
  list: (params?: PaginatedParams) => apiClient.get('/media', params),
  upload: (data: FormData) =>
    fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1'}/admin/media/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${typeof window !== 'undefined' ? localStorage.getItem('admin_token') : ''}`,
      },
      body: data,
    }).then((r) => r.json()),
  delete: (id: string) => apiClient.delete(`/media/${id}`),
};
