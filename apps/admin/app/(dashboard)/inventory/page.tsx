'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@repo/ui/badge';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { inventoryApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';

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
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [change, setChange] = useState('');
  const [changeType, setChangeType] = useState('manual_adjustment');
  const [notes, setNotes] = useState('');
  const queryClient = getQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.inventory.list({ q: search }),
    queryFn: async () => {
      const res = await inventoryApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as InventoryRow[];
    },
  });

  const adjustMutation = useMutation({
    mutationFn: async () => {
      if (!selectedVariantId) return;
      const n = Number(change);
      await inventoryApi.adjust(selectedVariantId, n, changeType, notes || undefined);
    },
    onSuccess: async () => {
      setSelectedVariantId(null);
      setChange('');
      setNotes('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.list({ q: search }) });
    },
  });

  const columnsWithActions = useMemo<ColumnDef<InventoryRow>[]>(() => {
    return [
      ...columns,
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={() => setSelectedVariantId(row.original.id)}>
              Adjust
            </Button>
          </div>
        ),
      },
    ];
  }, []);

  return (
    <>
      <PageHeader title="Inventory" description="Track stock levels across all products" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search by SKU or product..." />
      </div>
      {selectedVariantId ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-lg">Adjust stock</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-4">
            <Input value={selectedVariantId} readOnly />
            <Input value={change} onChange={(e) => setChange(e.target.value)} inputMode="numeric" placeholder="Change (e.g. 5 or -2)" />
            <Input value={changeType} onChange={(e) => setChangeType(e.target.value)} placeholder="Change type" />
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" />
            <div className="md:col-span-4 flex gap-2">
              <Button onClick={() => adjustMutation.mutate()} disabled={!change || adjustMutation.isPending}>
                Save
              </Button>
              <Button variant="outline" onClick={() => setSelectedVariantId(null)}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columnsWithActions} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
