import type { NotificationListResponse } from '@repo/types';
import { api } from '@/core/api/client';
import type { AddressEntity, AddressInput, CmsPageDto, CmsPolicy, FaqItem, FeatureFlag, LoyaltyBalance, PromotionEntity, PublicSettings } from '@/core/api/types';

export const accountApi = {
  addresses: (signal?: AbortSignal) => api.get<AddressEntity[]>('/users/me/addresses', { signal }),
  createAddress: (input: AddressInput) => api.post<AddressEntity>('/users/me/addresses', input),
  updateAddress: (id: string, input: Partial<AddressInput>) => api.patch<AddressEntity>(`/users/me/addresses/${id}`, input),
  deleteAddress: (id: string) => api.delete<{ message: string }>(`/users/me/addresses/${id}`),

  loyaltyBalance: (signal?: AbortSignal) => api.get<LoyaltyBalance>('/loyalty/balance', { signal }),

  notifications: (page: number, signal?: AbortSignal) => api.get<NotificationListResponse>('/notifications', { params: { page, limit: 20 }, signal }),
  unreadCount: (signal?: AbortSignal) => api.get<{ unreadCount: number }>('/notifications/unread-count', { signal, timeoutMs: 6_000 }),
  markRead: (id: string) => api.patch<null>(`/notifications/${id}/read`),
  markAllRead: () => api.patch<null>('/notifications/read-all'),
  deleteNotification: (id: string) => api.delete<null>(`/notifications/${id}`),
};

export const contentApi = {
  settings: (signal?: AbortSignal) => api.get<PublicSettings>('/settings/public', { signal, anonymous: true }),
  flags: (signal?: AbortSignal) => api.get<FeatureFlag[]>('/feature-flags', { signal, anonymous: true }),
  policies: (signal?: AbortSignal) => api.get<CmsPolicy[]>('/cms/policies', { signal, anonymous: true }),
  policy: (slug: string, signal?: AbortSignal) => api.get<CmsPolicy>(`/cms/policies/${encodeURIComponent(slug)}`, { signal, anonymous: true }),
  page: (slug: string, signal?: AbortSignal) => api.get<CmsPageDto>(`/cms/pages/${encodeURIComponent(slug)}`, { params: { device: 'mobile' }, signal, anonymous: true }),
  faqs: (signal?: AbortSignal) => api.get<FaqItem[]>('/faqs', { signal, anonymous: true }),
  promotions: (signal?: AbortSignal) => api.get<PromotionEntity[]>('/marketing/promotions/active', { signal, anonymous: true }),
  contact: (input: { name: string; email: string; subject: string; message: string }) => api.post<null>('/contact', input, { anonymous: true }),
};
