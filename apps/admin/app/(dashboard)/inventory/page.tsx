'use client';

import { useEffect, useMemo, useState } from 'react';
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
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { getQueryClient } from '@/lib/query-client';
import { toast } from 'sonner';
import { KpiStrip } from '@/components/kpi-strip';
import { formatNumber } from '@/lib/utils';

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

const PAGE_SIZE = 25;

export default function InventoryPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  // Every keystroke previously became a request, each an unindexed scan.
  const debouncedSearch = useDebouncedValue(search);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);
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
    queryKey: queryKeys.inventory.list({ q: debouncedSearch, page }),
    queryFn: async () => {
      const res = await inventoryApi.list({
        q: debouncedSearch || undefined,
        limit: PAGE_SIZE,
        page,
      });
      // The endpoint already returned a total; the page discarded it and let the
      // table paginate a flat 50-row slice at pageSize 10, so rows 51+ were
      // unreachable by any control on the screen.
      const payload = res.data as { items: InventoryRow[]; pagination?: { total: number } };
      return { items: payload.items ?? [], total: payload.pagination?.total ?? 0 };
    },
    placeholderData: (previous) => previous,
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
      <KpiStrip
        loading={!summary}
        items={[
          { label: 'SKUs', value: formatNumber(summary?.totalSkus) },
          { label: 'Available', value: formatNumber(summary?.totalAvailable), tone: 'success' },
          { label: 'Reserved', value: formatNumber(summary?.totalReserved) },
          { label: 'Low stock', value: formatNumber(summary?.lowStockCount), tone: 'warning' },
          { label: 'Out of stock', value: formatNumber(summary?.outOfStockCount), tone: 'danger' },
        ]}
      />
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
        <DataTable
          columns={columnsWithActions}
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
