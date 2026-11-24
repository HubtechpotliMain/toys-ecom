import type { AdminUser } from '@repo/types';
import { apiClient, clearAuthToken, setAuthToken } from './api-client';
import { useAdminAuthStore } from './auth-store';
import { getQueryClient } from './query-client';
import { sessionManager } from './session-manager';
import { announceSignedOut } from './auth/session-refresh';

/**
 * Admin authentication is a TWO-STEP flow.
 *
 * `loginAdmin` verifies the password and returns a short-lived challenge; it
 * never yields an access token. Only `verifyMfaCode`, `verifyRecoveryCode` or
 * `completeTwoFactorSetup` produce an authenticated session. Nothing in this
 * module can sign a user in with a password alone.
 */

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  permissions: string[];
  status: string;
  twoFactorStatus: string;
}

interface AuthenticatedResponse {
  status: 'authenticated';
  admin: AuthenticatedAdmin;
  tokens: { accessToken: string; sessionToken?: string; expiresIn: number };
  sessionTtlMs: number;
  /** Present only on the enrolment response — shown once, never re-fetchable. */
  recoveryCodes?: string[];
}

export type LoginChallenge =
  | { status: 'mfa_required'; mfaToken: string; expiresInSeconds: number }
  | { status: 'mfa_setup_required'; mfaToken: string; expiresInSeconds: number };

function wipeReactQueryCache(): void {
  try {
    const qc = getQueryClient();
    void qc.cancelQueries();
    qc.clear();
  } catch {
    // QueryClient may not exist yet during bootstrap.
  }
}

/** Adopt an authenticated response into the client-side session. */
function adoptSession(payload: AuthenticatedResponse): AuthenticatedAdmin {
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
  return payload.admin;
}

// ─── Step 1: password ────────────────────────────────────────────────────────

export async function loginAdmin(email: string, password: string): Promise<LoginChallenge> {
  const response = await apiClient.post<LoginChallenge>('/auth/login', { email, password });
  const payload = response.data;
  if (!payload?.mfaToken) throw new Error('Sign-in failed');
  return payload;
}

// ─── Step 2: second factor ───────────────────────────────────────────────────

export async function verifyMfaCode(
  mfaToken: string,
  code: string,
): Promise<AuthenticatedAdmin> {
  const response = await apiClient.post<AuthenticatedResponse>('/auth/mfa/verify', {
    mfaToken,
    code,
  });
  if (!response.data?.tokens?.accessToken) throw new Error('Verification failed');
  return adoptSession(response.data);
}

export async function verifyRecoveryCode(
  mfaToken: string,
  recoveryCode: string,
): Promise<AuthenticatedAdmin> {
  const response = await apiClient.post<AuthenticatedResponse>('/auth/mfa/recovery', {
    mfaToken,
    recoveryCode,
  });
  if (!response.data?.tokens?.accessToken) throw new Error('Verification failed');
  return adoptSession(response.data);
}

// ─── Mandatory enrolment ─────────────────────────────────────────────────────

export interface TwoFactorSetup {
  secret: string;
  otpauthUri: string;
  issuer: string;
  account: string;
}

export async function startTwoFactorSetup(mfaToken: string): Promise<TwoFactorSetup> {
  const response = await apiClient.post<TwoFactorSetup>('/auth/mfa/setup/start', { mfaToken });
  if (!response.data?.otpauthUri) throw new Error('Unable to start two-factor setup');
  return response.data;
}

export async function completeTwoFactorSetup(
  mfaToken: string,
  code: string,
): Promise<{ admin: AuthenticatedAdmin; recoveryCodes: string[] }> {
  const response = await apiClient.post<AuthenticatedResponse>('/auth/mfa/setup/verify', {
    mfaToken,
    code,
  });
  if (!response.data?.tokens?.accessToken) throw new Error('Verification failed');
  return {
    admin: adoptSession(response.data),
    recoveryCodes: response.data.recoveryCodes ?? [],
  };
}

// ─── Session ─────────────────────────────────────────────────────────────────

export async function logoutAdmin(): Promise<void> {
  try {
    // Cookie-based so it still works when the access token has expired.
    await apiClient.post('/auth/logout-cookie');
  } finally {
    wipeReactQueryCache();
    clearAuthToken();
    sessionManager.reset();
    announceSignedOut();
  }
}

export interface CurrentAdmin extends AdminUser {
  status: string;
  twoFactorStatus: string;
  twoFactorEnrolledAt: string | null;
  recoveryCodesRemaining: number;
  passwordChangedAt: string | null;
  lastLoginAt: string | null;
}

export async function getCurrentAdmin(): Promise<CurrentAdmin> {
  const response = await apiClient.get<CurrentAdmin>('/auth/me');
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

export interface AdminSessionSummary {
  id: string;
  current: boolean;
  deviceLabel: string | null;
  clientName: string | null;
  clientOs: string | null;
  ipAddress: string | null;
  lastActivityAt: string;
  createdAt: string;
  expiresAt: string;
}

export async function listAdminSessions(): Promise<AdminSessionSummary[]> {
  const response = await apiClient.get<AdminSessionSummary[]>('/auth/sessions');
  return response.data ?? [];
}

export async function revokeAdminSession(sessionId: string): Promise<void> {
  await apiClient.delete(`/auth/sessions/${sessionId}`);
}

export async function revokeOtherAdminSessions(): Promise<void> {
  await apiClient.post('/auth/sessions/revoke-others');
}

// ─── Password ────────────────────────────────────────────────────────────────

export async function changeAdminPassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ message: string }> {
  const response = await apiClient.post<{ message: string }>('/auth/change-password', {
    currentPassword,
    newPassword,
  });
  return response.data ?? { message: 'Password changed.' };
}

export async function requestAdminPasswordReset(email: string): Promise<{ message: string }> {
  const response = await apiClient.post<{ message: string }>('/auth/forgot-password', { email });
  return (
    response.data ?? {
      message: 'If that email belongs to an administrator account, a reset link is on its way.',
    }
  );
}

export async function completeAdminPasswordReset(
  token: string,
  password: string,
): Promise<{ message: string }> {
  const response = await apiClient.post<{ message: string }>('/auth/reset-password', {
    token,
    password,
  });
  return response.data ?? { message: 'Password updated.' };
}

// ─── Invitations ─────────────────────────────────────────────────────────────

export interface InvitationDetails {
  email: string;
  firstName: string;
  lastName: string;
  roleName: string;
  expiresAt: string;
}

export async function inspectInvitation(token: string): Promise<InvitationDetails> {
  const response = await apiClient.get<InvitationDetails>('/auth/invitation', { token });
  if (!response.data) throw new Error('Invitation not found');
  return response.data;
}

export async function acceptInvitation(
  token: string,
  password: string,
): Promise<{ message: string; email: string }> {
  const response = await apiClient.post<{ message: string; email: string }>(
    '/auth/invitation/accept',
    { token, password },
  );
  if (!response.data) throw new Error('Unable to accept the invitation');
  return response.data;
}

// ─── Two-factor management ───────────────────────────────────────────────────

export interface TwoFactorStatus {
  twoFactorStatus: string;
  enrolledAt: string | null;
  recoveryCodesRemaining: number;
}

export async function getTwoFactorStatus(): Promise<TwoFactorStatus> {
  const response = await apiClient.get<TwoFactorStatus>('/auth/mfa/status');
  if (!response.data) throw new Error('Unable to read two-factor status');
  return response.data;
}

export async function regenerateRecoveryCodes(
  password: string,
  code: string,
): Promise<string[]> {
  const response = await apiClient.post<{ recoveryCodes: string[] }>(
    '/auth/mfa/recovery-codes/regenerate',
    { password, code },
  );
  return response.data?.recoveryCodes ?? [];
}

// ─── Step-up re-authentication ───────────────────────────────────────────────

export interface StepUpState {
  verified: boolean;
  expiresAt: string | null;
}

export async function getStepUpStatus(): Promise<StepUpState> {
  const response = await apiClient.get<StepUpState>('/auth/step-up/status');
  return response.data ?? { verified: false, expiresAt: null };
}

export async function verifyStepUp(password: string, code: string): Promise<StepUpState> {
  const response = await apiClient.post<{ verified: boolean; expiresAt: string }>(
    '/auth/step-up',
    { password, code },
  );
  return { verified: true, expiresAt: response.data?.expiresAt ?? null };
}

// ─── First-run bootstrap ─────────────────────────────────────────────────────

export async function getBootstrapStatus(): Promise<{
  available: boolean;
  alreadyInitialised: boolean;
}> {
  const response = await apiClient.get<{ available: boolean; alreadyInitialised: boolean }>(
    '/auth/bootstrap/status',
  );
  return response.data ?? { available: false, alreadyInitialised: true };
}
