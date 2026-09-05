import type { AuthSessionResponse, CustomerPreferences, SessionSummary } from '@repo/types';
import { api } from '@/core/api/client';
import { BEARER_TRANSPORT_HEADERS } from '@/core/api/headers';

/** Every token-issuing call declares bearer transport (docs §6). */
const issuing = { headers: BEARER_TRANSPORT_HEADERS, anonymous: true, noRefresh: true, retry: 'never' as const };

export interface MeResponse {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  avatarUrl: string | null;
  emailVerifiedAt: string | null;
  role: string;
}

export const authApi = {
  register: (input: { email: string; password: string; firstName: string; lastName: string; phone?: string }) =>
    api.post<AuthSessionResponse>('/auth/register', input, issuing),

  login: (input: { email: string; password: string }) =>
    api.post<AuthSessionResponse>('/auth/login', { ...input, rememberMe: true }, issuing),

  sendOtp: (email: string) => api.post<{ message: string }>('/auth/otp/send', { identifier: email, type: 'email' }, { anonymous: true, noRefresh: true }),

  verifyLoginOtp: (email: string, code: string) =>
    api.post<AuthSessionResponse>('/auth/otp/verify-login', { identifier: email, type: 'email', code }, issuing),

  nativeOAuth: (provider: 'google' | 'apple', idToken: string, fullName?: string) =>
    api.post<AuthSessionResponse>(`/auth/oauth/${provider}/native`, { idToken, ...(fullName ? { fullName } : {}) }, issuing),

  forgotPassword: (email: string) => api.post<{ message: string }>('/auth/forgot-password', { email }, { anonymous: true, noRefresh: true }),

  resetPassword: (token: string, password: string) => api.post<{ message: string }>('/auth/reset-password', { token, password }, { anonymous: true, noRefresh: true }),

  changePassword: (currentPassword: string, newPassword: string) => api.post<{ message: string }>('/auth/change-password', { currentPassword, newPassword }),

  logout: (refreshToken: string) => api.post<{ message: string }>('/auth/logout', { refreshToken }, { noRefresh: true, timeoutMs: 6_000 }),

  logoutAll: () => api.post<{ message: string }>('/auth/logout-all', undefined, { noRefresh: true, timeoutMs: 6_000 }),

  sessions: () => api.get<SessionSummary[]>('/auth/sessions'),

  revokeSession: (id: string) => api.delete<{ message: string }>(`/auth/sessions/${id}`),

  me: () => api.get<MeResponse>('/users/me'),

  updateProfile: (input: { firstName?: string; lastName?: string; phone?: string }) => api.patch<Partial<MeResponse>>('/users/me', input),

  preferences: () => api.get<CustomerPreferences>('/users/me/preferences'),

  updatePreferences: (input: Partial<CustomerPreferences>) => api.patch<CustomerPreferences>('/users/me/preferences', input),

  requestDelete: () => api.post<{ message: string }>('/users/me/delete-request'),

  deactivate: () => api.post<{ message: string }>('/users/me/deactivate'),
};
