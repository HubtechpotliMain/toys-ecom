'use client';

import { useQuery } from '@tanstack/react-query';
import { settleAll } from '@/lib/api/retry';
import { adminsApi, rolesApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useApi } from '@/lib/hooks/use-api';

export function useAdminsList() {
  return useApi({
    queryKey: queryKeys.admins.list({}),
    queryFn: async () => {
      const res = await adminsApi.list();
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to load admins');
      return (res.data ?? []) as Array<{
        id: string;
        email: string;
        firstName: string;
        lastName: string;
        roleId: string;
        isActive: boolean;
        lastLoginAt: string | null;
      }>;
    },
  });
}

export function useRolesList() {
  return useApi({
    queryKey: queryKeys.roles.list({}),
    queryFn: async () => {
      const res = await rolesApi.list();
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to load roles');
      return (res.data ?? []) as Array<{ id: string; name: string }>;
    },
  });
}

/** Fault-tolerant combined admins + roles — uses allSettled so one API failure does not block the other. */
export function useAdminsWithRoles(search: string) {
  return useQuery({
    queryKey: queryKeys.admins.list({ q: search, combined: true }),
    queryFn: async () => {
      const settled = await settleAll({
        admins: async () => {
          const res = await adminsApi.list();
          if (!res.success) throw new Error(res.error?.message ?? 'Failed to load admins');
          return res.data ?? [];
        },
        roles: async () => {
          const res = await rolesApi.list();
          if (!res.success) throw new Error(res.error?.message ?? 'Failed to load roles');
          return res.data ?? [];
        },
      });

      const roles = settled.roles.ok
        ? (settled.roles.data as Array<{ id: string; name: string }>)
        : [];
      const roleMap = Object.fromEntries(roles.map((r) => [r.id, r.name]));

      const admins = settled.admins.ok
        ? (settled.admins.data as Array<{
            id: string;
            email: string;
            firstName: string;
            lastName: string;
            roleId: string;
            isActive: boolean;
            lastLoginAt: string | null;
          }>)
        : [];

      return {
        rows: admins.map((admin) => ({
          ...admin,
          roleName: roleMap[admin.roleId] ?? 'Unknown',
        })),
        errors: {
          admins: settled.admins.ok ? null : settled.admins.error,
          roles: settled.roles.ok ? null : settled.roles.error,
        },
        partial: !settled.admins.ok || !settled.roles.ok,
      };
    },
  });
}
