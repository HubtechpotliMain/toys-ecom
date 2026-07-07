'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { plmApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency } from '@/lib/utils';

interface PlmProductRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  brandName: string | null;
  basePrice: string;
  health: { score: number };
}

const columns: ColumnDef<PlmProductRow>[] = [
  {
    accessorKey: 'name',
    header: 'Product',
    cell: ({ row }) => (
      <Link href={`/products/${row.original.id}`} className="font-medium text-primary hover:underline">
        {row.original.name}
      </Link>
    ),
  },
  { accessorKey: 'brandName', header: 'Brand' },
  {
    accessorKey: 'basePrice',
    header: 'Price',
    cell: ({ row }) => formatCurrency(row.original.basePrice),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <Badge variant="secondary">{row.original.status}</Badge>,
  },
  {
    accessorKey: 'health.score',
    header: 'Quality',
    cell: ({ row }) => `${row.original.health.score}%`,
  },
];

export default function ProductsPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.plm.search({ q: search }),
    queryFn: async () => {
      const res = await plmApi.search({ q: search || undefined, limit: 50 });
      return (res.data as { data: PlmProductRow[] })?.data ?? [];
    },
  });

  return (
    <>
      <PageHeader
        title="Products"
        description="Manage your product catalog with lifecycle status"
        actions={
          <Button asChild>
            <Link href="/products/new">
              <Plus className="mr-2 h-4 w-4" />
              Add Product
            </Link>
          </Button>
        }
      />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search products..." />
      </div>
      {isError ? <ErrorState onRetry={() => refetch()} /> : <DataTable columns={columns} data={data ?? []} loading={isLoading} />}
    </>
  );
}
