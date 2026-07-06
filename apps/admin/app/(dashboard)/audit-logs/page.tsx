'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { auditLogsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime } from '@/lib/utils';

interface AuditLogRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  adminName: string;
  ipAddress: string;
  createdAt: string;
}

const columns: ColumnDef<AuditLogRow>[] = [
  { accessorKey: 'action', header: 'Action' },
  { accessorKey: 'entityType', header: 'Entity' },
  { accessorKey: 'entityId', header: 'Entity ID' },
  { accessorKey: 'adminName', header: 'Admin' },
  { accessorKey: 'ipAddress', header: 'IP' },
  {
    accessorKey: 'createdAt',
    header: 'Timestamp',
    cell: ({ row }) => formatDateTime(row.original.createdAt),
  },
];

export default function AuditLogsPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.auditLogs.list({ q: search }),
    queryFn: async () => {
      const res = await auditLogsApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as AuditLogRow[];
    },
  });

  return (
    <>
      <PageHeader title="Audit Logs" description="Track admin actions and changes" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search logs..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
