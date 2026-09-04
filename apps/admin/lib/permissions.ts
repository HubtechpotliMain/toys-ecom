'use client';

import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCurrentAdmin } from '@/lib/auth';
import { queryKeys } from '@/lib/query-keys';
import { useAdminAuthStore } from '@/lib/auth-store';
import { isAuthFailure } from '@/lib/api-client';

/**
 * The one place the admin UI asks "is this allowed?".
 *
 * Two rules, both load-bearing:
 *
 * 1. **Ask for a permission, never a role.** `can('seo:write')` survives a role
 *    being renamed or a permission being moved between roles; `role === 'product_manager'`
 *    scattered across 150 pages does not. The only legitimate role check is the
 *    super-admin escape hatch below, which mirrors what `RbacService` does
 *    server-side.
 *
 * 2. **This is presentation, not authorization.** Hiding a button prevents a
 *    confusing 403; it does not prevent the action. Every one of these
 *    permissions is independently enforced by `PermissionsGuard` on the API,
 *    which resolves the caller's role from the database on every request. If
 *    this file returned `true` for everything, the backend would still refuse.
 */

export interface AdminPermissionState {
  /** True once the real profile (or a cached one) has arrived. */
  ready: boolean;
  role?: string;
  permissions: string[];
  isSuperAdmin: boolean;
  /** Every listed permission must be held. */
  can: (...required: string[]) => boolean;
  /** At least one listed permission must be held. */
  canAny: (...required: string[]) => boolean;
}

export function useAdminPermissions(): AdminPermissionState {
  const cachedProfile = useAdminAuthStore((s) => s.profile);
  const profileHydrated = useAdminAuthStore((s) => s.profileHydrated);

  const { data: admin } = useQuery({
    queryKey: queryKeys.auth.me,
    queryFn: getCurrentAdmin,
    staleTime: 60_000,
    retry: (count, error) => {
      if (isAuthFailure(error)) return false;
      return count < 1;
    },
  });

  const effective = admin ?? cachedProfile;
  const ready = Boolean(admin) || (profileHydrated && Boolean(cachedProfile));
  const role = effective?.role;
  const isSuperAdmin = role === 'super_admin';

  const permissions = useMemo(() => effective?.permissions ?? [], [effective]);
  const owned = useMemo(() => new Set(permissions), [permissions]);

  const can = useCallback(
    (...required: string[]) => {
      if (isSuperAdmin) return true;
      if (!required.length) return true;
      return required.every((p) => owned.has(p));
    },
    [isSuperAdmin, owned],
  );

  const canAny = useCallback(
    (...required: string[]) => {
      if (isSuperAdmin) return true;
      if (!required.length) return true;
      return required.some((p) => owned.has(p));
    },
    [isSuperAdmin, owned],
  );

  return { ready, role, permissions, isSuperAdmin, can, canAny };
}

/**
 * Non-hook form, for the rare caller that already holds the permission list
 * (the sidebar's group filter, the command palette's route filter).
 */
export function checkPermission(
  permissions: string[],
  role: string | undefined,
  required: string | undefined,
): boolean {
  if (!required) return true;
  if (role === 'super_admin') return true;
  return permissions.includes(required);
}
