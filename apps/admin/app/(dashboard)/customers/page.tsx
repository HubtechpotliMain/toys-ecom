'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { customersApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency, formatDate } from '@/lib/utils';
import { useDebouncedValue } from '@/hooks/use-debounced-value';

interface CustomerRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  orderCount: number;
  totalSpent: string;
  createdAt: string;
}

const columns: ColumnDef<CustomerRow>[] = [
  {
    accessorKey: 'name',
    header: 'Name',
    cell: ({ row }) => `${row.original.firstName} ${row.original.lastName}`,
  },
  { accessorKey: 'email', header: 'Email' },
  { accessorKey: 'phone', header: 'Phone' },
  { accessorKey: 'orderCount', header: 'Orders' },
  {
    accessorKey: 'totalSpent',
    header: 'Total Spent',
    cell: ({ row }) => formatCurrency(row.original.totalSpent),
  },
  {
    accessorKey: 'createdAt',
    header: 'Joined',
    cell: ({ row }) => formatDate(row.original.createdAt),
  },
];

const PAGE_SIZE = 25;

export default function CustomersPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  // Raw input used to go straight into the query key and the request, so typing
  // "sharma" fired six calls, each an unindexed ILIKE scan across users.
  const debouncedSearch = useDebouncedValue(search);

  // `/customers?q=…` (from the global search palette) opens pre-filtered.
  // Read once on mount rather than through useSearchParams, which would need
  // a Suspense boundary around this whole page.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q');
    if (q) setSearch(q.slice(0, 100));
  }, []);

  // A new search has to restart at page 1, or the user lands on an empty page.
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.customers.list({ q: debouncedSearch, page }),
    queryFn: async () => {
      const res = await customersApi.list({
        q: debouncedSearch || undefined,
        limit: PAGE_SIZE,
        page,
      });
      // The endpoint now returns { items, meta } so the table can page over the
      // whole result set. It previously fetched a flat 50 and paginated that
      // slice at pageSize 10 — so it claimed "Page 1 of 5" and rows 51+ could
      // not be reached by any control on the screen.
      const payload = res.data as { items?: CustomerRow[]; meta?: { total: number } } | CustomerRow[] | undefined;
      if (Array.isArray(payload)) return { items: payload, total: payload.length };
      return { items: payload?.items ?? [], total: payload?.meta?.total ?? 0 };
    },
    placeholderData: (previous) => previous,
  });

  return (
    <>
      <PageHeader title="Customers" description="View and manage customer accounts" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search customers..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={data?.items ?? []}
          loading={isLoading}
          pageSize={PAGE_SIZE}
          rowCount={data?.total ?? 0}
          pageIndex={page - 1}
          onPageChange={(next) => setPage(next + 1)}
        />
      )}
    </>
  );
}
