'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { adminsApi, rolesApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';

interface AdminRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roleId: string;
  roleName: string;
  isActive: boolean;
  lastLoginAt: string | null;
}

const columns: ColumnDef<AdminRow>[] = [
  {
    accessorKey: 'name',
    header: 'Name',
    cell: ({ row }) => `${row.original.firstName} ${row.original.lastName}`,
  },
  { accessorKey: 'email', header: 'Email' },
  { accessorKey: 'roleName', header: 'Role' },
  {
    accessorKey: 'isActive',
    header: 'Status',
    cell: ({ row }) => (
      <StatusBadge status={row.original.isActive ? 'active' : 'inactive'} />
    ),
  },
  {
    accessorKey: 'lastLoginAt',
    header: 'Last Login',
    cell: ({ row }) =>
      row.original.lastLoginAt ? formatDate(row.original.lastLoginAt) : 'Never',
  },
];

export default function AdminsPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.admins.list({ q: search }),
    queryFn: async () => {
      const [adminsRes, rolesRes] = await Promise.all([adminsApi.list(), rolesApi.list()]);
      const roles = (rolesRes.data ?? []) as Array<{ id: string; name: string }>;
      const admins = (adminsRes.data ?? []) as Array<Omit<AdminRow, 'roleName'>>;
      const roleMap = Object.fromEntries(roles.map((r) => [r.id, r.name]));
      return admins.map((admin) => ({
        ...admin,
        roleName: roleMap[admin.roleId] ?? 'Unknown',
      })) as AdminRow[];
    },
  });

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data;
    return data.filter(
      (row) =>
        row.email.toLowerCase().includes(q) ||
        row.firstName.toLowerCase().includes(q) ||
        row.lastName.toLowerCase().includes(q) ||
        row.roleName.toLowerCase().includes(q),
    );
  }, [data, search]);

  return (
    <>
      <PageHeader title="Admins" description="Manage admin user accounts" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search admins..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={filtered} loading={isLoading} />
      )}
    </>
  );
}
