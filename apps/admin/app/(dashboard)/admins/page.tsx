'use client';

import { useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { useAdminsWithRoles } from '@/lib/hooks/use-admins';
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

  const { data, isLoading, isError, refetch } = useAdminsWithRoles(search);

  const filtered = useMemo(() => {
    const rows = data?.rows ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.email.toLowerCase().includes(q) ||
        row.firstName.toLowerCase().includes(q) ||
        row.lastName.toLowerCase().includes(q) ||
        row.roleName.toLowerCase().includes(q),
    );
  }, [data?.rows, search]);

  const bothFailed = isError || (data?.partial && (data?.rows ?? []).length === 0 && data?.errors.admins && data?.errors.roles);

  return (
    <>
      <PageHeader title="Admins" description="Manage admin user accounts" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search admins..." />
      </div>
      {data?.partial && !bothFailed ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Some data may be incomplete.
          {data.errors.admins ? ` Admins: ${data.errors.admins}.` : ''}
          {data.errors.roles ? ` Roles: ${data.errors.roles}.` : ''}
        </p>
      ) : null}
      {bothFailed ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={filtered} loading={isLoading} />
      )}
    </>
  );
}
