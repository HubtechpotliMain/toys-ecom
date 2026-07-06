'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { supportApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime } from '@/lib/utils';

interface TicketRow {
  id: string;
  ticketNumber: string;
  subject: string;
  customerName: string;
  status: string;
  priority: string;
  createdAt: string;
}

const columns: ColumnDef<TicketRow>[] = [
  { accessorKey: 'ticketNumber', header: 'Ticket #' },
  { accessorKey: 'subject', header: 'Subject' },
  { accessorKey: 'customerName', header: 'Customer' },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
  { accessorKey: 'priority', header: 'Priority' },
  {
    accessorKey: 'createdAt',
    header: 'Created',
    cell: ({ row }) => formatDateTime(row.original.createdAt),
  },
];

export default function SupportPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.support.list({ q: search }),
    queryFn: async () => {
      const res = await supportApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as TicketRow[];
    },
  });

  return (
    <>
      <PageHeader title="Support Tickets" description="Manage customer support requests" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search tickets..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
