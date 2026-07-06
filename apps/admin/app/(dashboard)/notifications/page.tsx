'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { notificationsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime } from '@/lib/utils';

interface NotificationRow {
  id: string;
  title: string;
  type: string;
  recipientCount: number;
  sentAt: string;
  status: string;
}

const columns: ColumnDef<NotificationRow>[] = [
  { accessorKey: 'title', header: 'Title' },
  { accessorKey: 'type', header: 'Type' },
  { accessorKey: 'recipientCount', header: 'Recipients' },
  { accessorKey: 'status', header: 'Status' },
  {
    accessorKey: 'sentAt',
    header: 'Sent',
    cell: ({ row }) => formatDateTime(row.original.sentAt),
  },
];

export default function NotificationsPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.notifications.list({ q: search }),
    queryFn: async () => {
      const res = await notificationsApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as NotificationRow[];
    },
  });

  return (
    <>
      <PageHeader title="Notifications" description="View and send customer notifications" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search notifications..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
