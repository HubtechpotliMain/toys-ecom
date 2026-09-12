'use server';

import { setAuthTokens, clearAuthTokens, getRefreshToken } from '@/lib/auth-server';
import { apiFetch } from '@/lib/api-client';
import type { AuthTokens } from '@repo/types';

export async function sendOtpAction(phone: string) {
  try {
    const res = await apiFetch<{ success: boolean; error?: { message: string } }>('/auth/otp/send', {
      method: 'POST',
      body: { identifier: phone, type: 'phone' },
    });
    return { success: res.success };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to send OTP';
    return { success: false, error: message };
  }
}

export async function verifyLoginOtpAction(phone: string, code: string) {
  try {
    const res = await apiFetch<{
      success: boolean;
      user?: Record<string, unknown>;
      tokens?: AuthTokens;
      refreshTtlMs?: number;
    }>('/auth/otp/verify-login', {
      method: 'POST',
      body: { identifier: phone, type: 'phone', code },
    });

    if (res.data?.tokens) {
      await setAuthTokens(res.data.tokens, res.data?.refreshTtlMs);
    }

    return { success: true, user: res.data?.user, tokens: res.data?.tokens };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid OTP';
    return { success: false, error: message };
  }
}

export async function resendOtpAction(phone: string) {
  try {
    const res = await apiFetch<{ success: boolean; error?: { message: string } }>('/auth/otp/resend', {
      method: 'POST',
      body: { identifier: phone, type: 'phone' },
    });
    return { success: res.success };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to resend OTP';
    return { success: false, error: message };
  }
}

export async function logoutAction() {
  try {
    const refreshToken = await getRefreshToken();
    if (refreshToken) {
      await apiFetch('/auth/logout', {
        method: 'POST',
        body: { refreshToken }
      });
    }
  } catch {
    // Ignore backend logout errors, just clear client cookies
  } finally {
    await clearAuthTokens();
  }
  return { success: true };
}

export async function verifyMagicLinkAction(email: string, token: string) {
  try {
    const res = await apiFetch<{
      success: boolean;
      user?: Record<string, unknown>;
      tokens?: AuthTokens;
      refreshTtlMs?: number;
    }>('/auth/magic-link/verify', {
      method: 'POST',
      body: { email, token },
    });

    if (res.data?.tokens) {
      await setAuthTokens(res.data.tokens, res.data?.refreshTtlMs);
    }

    return { success: true, user: res.data?.user };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Magic link expired or invalid';
    return { success: false, error: message };
  }
}
