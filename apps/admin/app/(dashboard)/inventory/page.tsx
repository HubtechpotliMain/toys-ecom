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
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { toast } from 'sonner';

interface InventoryRow {
  id: string;
  variantId: string;
  sku: string;
  productName: string;
  quantity: number;
  reservedQuantity: number;
  available: number;
  lowStockThreshold: number;
  status: string;
}

const columns: ColumnDef<InventoryRow>[] = [
  { accessorKey: 'sku', header: 'SKU' },
  { accessorKey: 'productName', header: 'Product' },
  { accessorKey: 'available', header: 'Available' },
  { accessorKey: 'reservedQuantity', header: 'Reserved' },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
      const status = row.original.status;
      if (status === 'out_of_stock') return <Badge variant="destructive">Out of Stock</Badge>;
      if (status === 'low_stock') return <Badge variant="destructive">Low Stock</Badge>;
      return <Badge variant="secondary">In Stock</Badge>;
    },
  },
];

export default function InventoryPage() {
  const [search, setSearch] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [selectedSku, setSelectedSku] = useState<string | null>(null);
  const [change, setChange] = useState('');
  const [changeType, setChangeType] = useState('manual_adjustment');
  const [notes, setNotes] = useState('');
  const queryClient = getQueryClient();

  const { data: summary } = useQuery({
    queryKey: queryKeys.inventory.summary,
    queryFn: async () => {
      const res = await inventoryApi.dashboardSummary();
      return res.data as {
        totalSkus: number;
        totalAvailable: number;
        totalReserved: number;
        lowStockCount: number;
        outOfStockCount: number;
      };
    },
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.inventory.list({ q: search }),
    queryFn: async () => {
      const res = await inventoryApi.list({ q: search || undefined, limit: 50 });
      const payload = res.data as { items: InventoryRow[]; pagination: { total: number } };
      return payload.items ?? [];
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
      setSelectedSku(null);
      setChange('');
      setNotes('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.success('Inventory adjusted successfully');
    },
    onError: (err: unknown) => {
      toast.error(`Adjustment failed — ${getQueryErrorMessage(err)}`);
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
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedVariantId(row.original.variantId);
                setSelectedSku(row.original.sku);
              }}
            >
              Adjust
            </Button>
          </div>
        ),
      },
    ];
  }, []);

  return (
    <>
      <PageHeader title="Inventory" description="Enterprise stock management across warehouses" />
      {summary ? (
        <div className="mb-6 grid gap-4 md:grid-cols-5">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">SKUs</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold">{summary.totalSkus}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Available</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold">{summary.totalAvailable}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Reserved</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold">{summary.totalReserved}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Low Stock</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold text-amber-600">{summary.lowStockCount}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Out of Stock</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold text-red-600">{summary.outOfStockCount}</p></CardContent>
          </Card>
        </div>
      ) : null}
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search by SKU, barcode, or product..." />
      </div>
      {selectedVariantId ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-lg">Adjust stock — {selectedSku}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-4">
            <Input value={change} onChange={(e) => setChange(e.target.value)} inputMode="numeric" placeholder="Change (e.g. 5 or -2)" />
            <Input value={changeType} onChange={(e) => setChangeType(e.target.value)} placeholder="Change type" />
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" />
            <div className="md:col-span-4 flex gap-2">
              <Button onClick={() => adjustMutation.mutate()} disabled={!change || adjustMutation.isPending}>
                Save
              </Button>
              <Button variant="outline" onClick={() => { setSelectedVariantId(null); setSelectedSku(null); }}>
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
