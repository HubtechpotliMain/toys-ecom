'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { rolesApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface RoleRow {
  id: string;
  name: string;
  description: string | null;
}

const columns: ColumnDef<RoleRow>[] = [
  { accessorKey: 'name', header: 'Role' },
  {
    accessorKey: 'description',
    header: 'Description',
    cell: ({ row }) => row.original.description ?? '—',
  },
];

export default function RolesPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.roles.list({ q: search }),
    queryFn: async () => {
      const res = await rolesApi.list();
      return (res.data ?? []) as RoleRow[];
    },
  });

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data;
    return data.filter(
      (row) =>
        row.name.toLowerCase().includes(q) ||
        (row.description?.toLowerCase().includes(q) ?? false),
    );
  }, [data, search]);

  return (
    <>
      <PageHeader title="Roles" description="Manage admin roles and permissions" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search roles..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={filtered} loading={isLoading} />
      )}
    </>
  );
}
