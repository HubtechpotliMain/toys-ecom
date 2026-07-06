'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { inventoryApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface InventoryRow {
  id: string;
  sku: string;
  productName: string;
  quantity: number;
  reservedQuantity: number;
  lowStockThreshold: number;
}

const columns: ColumnDef<InventoryRow>[] = [
  { accessorKey: 'sku', header: 'SKU' },
  { accessorKey: 'productName', header: 'Product' },
  { accessorKey: 'quantity', header: 'Available' },
  { accessorKey: 'reservedQuantity', header: 'Reserved' },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
      const low = row.original.quantity <= row.original.lowStockThreshold;
      return low ? (
        <Badge variant="destructive">Low Stock</Badge>
      ) : (
        <Badge variant="secondary">In Stock</Badge>
      );
    },
  },
];

export default function InventoryPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.inventory.list({ q: search }),
    queryFn: async () => {
      const res = await inventoryApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as InventoryRow[];
    },
  });

  return (
    <>
      <PageHeader title="Inventory" description="Track stock levels across all products" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search by SKU or product..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
