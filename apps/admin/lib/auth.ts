import type { AdminUser, AuthTokens } from '@repo/types';
import { apiClient, clearAuthToken, setAuthToken } from './api-client';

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

export async function loginAdmin(email: string, password: string): Promise<LoginResponse> {
  const response = await apiClient.post<AdminLoginApiResponse>('/auth/login', { email, password });
  const payload = response.data;

  if (!payload?.tokens?.accessToken || !payload.admin) {
    throw new Error('Login failed');
  }

  setAuthToken(payload.tokens.accessToken);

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
    await apiClient.post('/auth/logout');
  } finally {
    clearAuthToken();
  }
}

export async function getCurrentAdmin(): Promise<AdminUser> {
  const response = await apiClient.get<AdminUser>('/auth/me');
  if (!response.data) throw new Error('Not authenticated');
  return response.data;
}
