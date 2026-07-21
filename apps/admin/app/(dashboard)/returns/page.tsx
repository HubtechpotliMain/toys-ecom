'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { returnsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime } from '@/lib/utils';

interface ReturnRow {
  id: string;
  returnNumber: string | null;
  orderNumber: string;
  status: string;
  reason: string;
  returnType: string;
  customerName: string;
  customerEmail: string;
  createdAt: string;
}

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'requested', label: 'Requested' },
  { value: 'approved', label: 'Approved' },
  { value: 'picked_up', label: 'Picked up' },
  { value: 'received', label: 'Received' },
  { value: 'qc_passed', label: 'QC passed' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'rejected', label: 'Rejected' },
];

const columns: ColumnDef<ReturnRow>[] = [
  {
    accessorKey: 'returnNumber',
    header: 'Return #',
    cell: ({ row }) => (
      <Link href={`/returns/${row.original.id}`} className="font-medium text-primary hover:underline">
        {row.original.returnNumber ?? row.original.id.slice(0, 8)}
      </Link>
    ),
  },
  { accessorKey: 'orderNumber', header: 'Order #' },
  { accessorKey: 'customerName', header: 'Customer' },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
  { accessorKey: 'reason', header: 'Reason' },
  {
    accessorKey: 'returnType',
    header: 'Type',
    cell: ({ row }) => <span className="uppercase text-xs">{row.original.returnType}</span>,
  },
  {
    accessorKey: 'createdAt',
    header: 'Date',
    cell: ({ row }) => formatDateTime(row.original.createdAt),
  },
];

export default function ReturnsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const { data: summary } = useQuery({
    queryKey: queryKeys.returns.summary,
    queryFn: async () => {
      const res = await returnsApi.dashboardSummary();
      return res.data as {
        requested: number;
        approved: number;
        inTransit: number;
        qcPending: number;
        refunded: number;
        pendingRefunds: number;
      };
    },
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.returns.list({ q: search, status }),
    queryFn: async () => {
      const res = await returnsApi.list({
        q: search || undefined,
        status: status || undefined,
        limit: 50,
      });
      const payload = res.data as { items: ReturnRow[] };
      return payload?.items ?? [];
    },
  });

  return (
    <>
      <PageHeader title="Returns" description="Return requests, QC, and refunds" />
      {summary ? (
        <div className="mb-6 grid gap-4 md:grid-cols-3 lg:grid-cols-6">
          {[
            ['Requested', summary.requested],
            ['Approved', summary.approved],
            ['In transit', summary.inTransit],
            ['QC pending', summary.qcPending],
            ['Refunded', summary.refunded],
            ['Pending refunds', summary.pendingRefunds],
          ].map(([label, value]) => (
            <Card key={String(label)}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{value as number}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Search return #, order #, email..." />
        <select
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {STATUS_FILTERS.map((f) => (
            <option key={f.value || 'all'} value={f.value}>{f.label}</option>
          ))}
        </select>
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
