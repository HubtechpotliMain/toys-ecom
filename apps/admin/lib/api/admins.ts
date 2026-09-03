import { apiClient } from '../api-client';

/**
 * Administrator management. Every mutating call here needs `admins:write` (or
 * `rbac:write` for role changes) AND a recent step-up re-authentication — the
 * API returns `STEP_UP_REQUIRED` when the second condition is unmet, which the
 * UI turns into a re-authentication prompt and a retry.
 */

export interface AdminRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roleId: string;
  roleName: string;
  isActive: boolean;
  status: 'invited' | 'active' | 'suspended' | 'disabled';
  twoFactorStatus: 'required' | 'enabled';
  lastLoginAt: string | null;
  createdAt: string;
  activeSessions: number;
  pendingInvitation: { invitedAt: string; expiresAt: string; expired: boolean } | null;
}

export interface AssignableRole {
  id: string;
  name: string;
  description: string | null;
}

export interface AdminSecurityOverview {
  status: string;
  twoFactorStatus: string;
  twoFactorEnrolledAt: string | null;
  recoveryCodesRemaining: number;
  lastLoginAt: string | null;
  passwordChangedAt: string | null;
  lockedUntil: string | null;
  activeSessions: number;
  pendingInvitation: { invitedAt: string; expiresAt: string; expired: boolean } | null;
}

export async function listAdmins(): Promise<AdminRow[]> {
  const response = await apiClient.get<AdminRow[]>('/admins');
  return response.data ?? [];
}

export async function listAssignableRoles(): Promise<AssignableRole[]> {
  const response = await apiClient.get<AssignableRole[]>('/admins/meta/roles');
  return response.data ?? [];
}

export async function getAdminSecurity(id: string): Promise<AdminSecurityOverview> {
  const response = await apiClient.get<AdminSecurityOverview>(`/admins/${id}/security`);
  if (!response.data) throw new Error('Unable to load security details');
  return response.data;
}

export async function inviteAdmin(input: {
  email: string;
  firstName: string;
  lastName: string;
  roleId: string;
}): Promise<{ id: string; email: string; message: string }> {
  const response = await apiClient.post<{ id: string; email: string; message: string }>(
    '/admins/invite',
    input,
  );
  if (!response.data) throw new Error('Unable to send the invitation');
  return response.data;
}

export async function resendInvitation(id: string): Promise<{ message: string }> {
  const response = await apiClient.post<{ message: string }>(`/admins/${id}/invite/resend`);
  return response.data ?? { message: 'Invitation re-sent.' };
}

export async function cancelInvitation(id: string): Promise<{ message: string }> {
  const response = await apiClient.delete<{ message: string }>(`/admins/${id}/invite`);
  return response.data ?? { message: 'Invitation cancelled.' };
}

export async function changeAdminRole(
  id: string,
  roleId: string,
  reason?: string,
): Promise<{ message: string }> {
  const response = await apiClient.patch<{ message: string }>(`/admins/${id}/role`, {
    roleId,
    reason,
  });
  return response.data ?? { message: 'Role changed.' };
}

export async function setAdminStatus(
  id: string,
  status: 'active' | 'suspended' | 'disabled',
  reason?: string,
): Promise<{ message: string }> {
  const response = await apiClient.patch<{ message: string }>(`/admins/${id}/status`, {
    status,
    reason,
  });
  return response.data ?? { message: 'Status updated.' };
}

export async function resetAdminPassword(
  id: string,
  reason?: string,
): Promise<{ message: string }> {
  const response = await apiClient.post<{ message: string }>(`/admins/${id}/reset-password`, {
    reason,
  });
  return response.data ?? { message: 'Reset link sent.' };
}

export async function resetAdminTwoFactor(
  id: string,
  reason?: string,
): Promise<{ message: string }> {
  const response = await apiClient.post<{ message: string }>(`/admins/${id}/reset-2fa`, { reason });
  return response.data ?? { message: 'Two-factor authentication reset.' };
}

export async function revokeAllAdminSessions(
  id: string,
  reason?: string,
): Promise<{ message: string }> {
  const response = await apiClient.post<{ message: string }>(
    `/admins/${id}/sessions/revoke-all`,
    { reason },
  );
  return response.data ?? { message: 'Sessions signed out.' };
}
