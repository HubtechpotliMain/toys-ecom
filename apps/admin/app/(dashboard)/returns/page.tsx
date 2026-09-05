'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { returnsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime, formatNumber } from '@/lib/utils';
import { KpiStrip } from '@/components/kpi-strip';
import { FilterBar, FilterField } from '@/components/filter-bar';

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

const RETURNS_PAGE_SIZE = 25;

export default function ReturnsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  // Zero-based to match DataTable's server-driven paging.
  const [pageIndex, setPageIndex] = useState(0);
  const changeSearch = (v: string) => { setSearch(v); setPageIndex(0); };
  const changeStatus = (v: string) => { setStatus(v); setPageIndex(0); };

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
    queryKey: queryKeys.returns.list({ q: search, status, page: pageIndex + 1 }),
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const res = await returnsApi.list({
        q: search || undefined,
        status: status || undefined,
        limit: RETURNS_PAGE_SIZE,
        page: pageIndex + 1,
      });
      // The API answers { items, pagination: { total } }; the total was
      // previously discarded, so returns past the first 50 were unreachable.
      const payload = res.data as { items: ReturnRow[]; pagination?: { total?: number } };
      return { rows: payload?.items ?? [], total: payload?.pagination?.total };
    },
  });

  return (
    <>
      <PageHeader title="Returns" description="Return requests, QC, and refunds" />
      <KpiStrip
        loading={!summary}
        items={[
          { label: 'Requested', value: formatNumber(summary?.requested), tone: 'warning' },
          { label: 'Approved', value: formatNumber(summary?.approved), tone: 'success' },
          { label: 'In transit', value: formatNumber(summary?.inTransit), tone: 'info' },
          { label: 'QC pending', value: formatNumber(summary?.qcPending), tone: 'warning' },
          { label: 'Refunded', value: formatNumber(summary?.refunded) },
          { label: 'Pending refunds', value: formatNumber(summary?.pendingRefunds), tone: 'danger' },
        ]}
      />
      <FilterBar
        search={
          <SearchInput
            value={search}
            onChange={changeSearch}
            placeholder="Search return #, order #, email…"
          />
        }
        activeCount={status ? 1 : 0}
        onClear={() => changeStatus('')}
      >
        <FilterField label="Status">
          <select
            className="h-10 rounded-lg border border-input bg-card px-3 text-sm"
            value={status}
            onChange={(e) => changeStatus(e.target.value)}
          >
            {STATUS_FILTERS.map((f) => (
              <option key={f.value || 'all'} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </FilterField>
      </FilterBar>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={data?.rows ?? []}
          loading={isLoading}
          pageSize={RETURNS_PAGE_SIZE}
          rowCount={data?.total}
          pageIndex={pageIndex}
          onPageChange={setPageIndex}
          emptyMessage="No return requests in this view."
        />
      )}
    </>
  );
}
