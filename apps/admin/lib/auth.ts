import type { AdminUser, AuthTokens } from '@repo/types';
import { apiClient, clearAuthToken, setAuthToken } from './api-client';
import { useAdminAuthStore } from './auth-store';
import { getQueryClient } from './query-client';
import { sessionManager } from './session-manager';

export interface LoginResponse {
  user: AdminUser;
  tokens: AuthTokens;
}

interface AdminLoginApiResponse {
  admin: AdminUser;
  tokens: {
    accessToken: string;
    sessionToken?: string;
    expiresIn: number;
  };
}

function wipeReactQueryCache(): void {
  try {
    const qc = getQueryClient();
    void qc.cancelQueries();
    qc.clear();
  } catch {
    // ignore
  }
}

export async function loginAdmin(email: string, password: string): Promise<LoginResponse> {
  const response = await apiClient.post<AdminLoginApiResponse>('/auth/login', { email, password });
  const payload = response.data;

  if (!payload?.tokens?.accessToken || !payload.admin) {
    throw new Error('Login failed');
  }

  setAuthToken(payload.tokens.accessToken);
  useAdminAuthStore.getState().setProfile({
    id: payload.admin.id,
    email: payload.admin.email,
    firstName: payload.admin.firstName,
    lastName: payload.admin.lastName,
    role: payload.admin.role,
    permissions: payload.admin.permissions ?? [],
  });
  sessionManager.reset();

  return {
    user: payload.admin,
    tokens: {
      accessToken: payload.tokens.accessToken,
      refreshToken: payload.tokens.sessionToken ?? '',
      expiresIn: payload.tokens.expiresIn,
    },
  };
}

export async function logoutAdmin(): Promise<void> {
  try {
    // Prefer cookie-based logout so it still works when access token expired/missing.
    await apiClient.post('/auth/logout-cookie');
  } finally {
    wipeReactQueryCache();
    clearAuthToken();
    sessionManager.reset();
  }
}

export async function getCurrentAdmin(): Promise<AdminUser> {
  const response = await apiClient.get<AdminUser>('/auth/me');
  if (!response.data) throw new Error('Not authenticated');
  const admin = response.data;
  useAdminAuthStore.getState().setProfile({
    id: admin.id,
    email: admin.email,
    firstName: admin.firstName,
    lastName: admin.lastName,
    role: admin.role,
    permissions: admin.permissions ?? [],
  });
  return admin;
}

export async function changeAdminPassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await apiClient.post('/auth/change-password', { currentPassword, newPassword });
}

export async function listAdminSessions() {
  const response = await apiClient.get<
    Array<{ id: string; ipAddress: string | null; userAgent: string | null; expiresAt: string }>
  >('/auth/sessions');
  return response.data ?? [];
}

export async function revokeAdminSession(sessionId: string) {
  await apiClient.delete(`/auth/sessions/${sessionId}`);
}
