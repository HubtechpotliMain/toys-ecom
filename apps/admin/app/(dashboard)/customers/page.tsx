'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { customersApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency, formatDate } from '@/lib/utils';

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

export default function CustomersPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.customers.list({ q: search }),
    queryFn: async () => {
      const res = await customersApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as CustomerRow[];
    },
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
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
