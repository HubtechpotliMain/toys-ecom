'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { fulfillmentApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { getQueryClient } from '@/lib/query-client';

interface PackingQueueRow {
  id: string;
  orderNumber: string;
  status: string;
  fulfillmentStatus: string;
  paymentMethod: string | null;
  warehouseId: string | null;
  totalAmount: string;
  customerName: string;
  customerEmail: string;
  itemCount: number;
  packingStatus: string | null;
  createdAt: string;
}

export default function FulfillmentPage() {
  const queryClient = getQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.fulfillment.packingQueue({}),
    queryFn: async () => {
      const res = await fulfillmentApi.packingQueue({ limit: 50 });
      return (res.data ?? []) as PackingQueueRow[];
    },
  });

  const startPack = useMutation({
    mutationFn: (orderId: string) => fulfillmentApi.startPack(orderId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['fulfillment'] });
    },
  });

  const completePack = useMutation({
    mutationFn: (orderId: string) => fulfillmentApi.completePack(orderId, { qualityChecked: true }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['fulfillment'] });
    },
  });

  const allocate = useMutation({
    mutationFn: (orderId: string) => fulfillmentApi.allocate(orderId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['fulfillment'] });
    },
  });

  const columns: ColumnDef<PackingQueueRow>[] = [
    {
      accessorKey: 'orderNumber',
      header: 'Order #',
      cell: ({ row }) => (
        <Link href={`/orders/${row.original.id}`} className="font-medium text-primary hover:underline">
          {row.original.orderNumber}
        </Link>
      ),
    },
    { accessorKey: 'customerName', header: 'Customer' },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: 'packingStatus',
      header: 'Packing',
      cell: ({ row }) =>
        row.original.packingStatus ? (
          <StatusBadge status={row.original.packingStatus} />
        ) : (
          <span className="text-xs text-muted-foreground">Not started</span>
        ),
    },
    {
      accessorKey: 'warehouseId',
      header: 'Warehouse',
      cell: ({ row }) => (
        <span className="text-xs font-mono text-muted-foreground">
          {row.original.warehouseId ? row.original.warehouseId.slice(0, 8) : 'Unassigned'}
        </span>
      ),
    },
    {
      accessorKey: 'totalAmount',
      header: 'Total',
      cell: ({ row }) => formatCurrency(row.original.totalAmount),
    },
    {
      accessorKey: 'createdAt',
      header: 'Date',
      cell: ({ row }) => formatDateTime(row.original.createdAt),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => {
        const o = row.original;
        return (
          <div className="flex justify-end gap-2">
            {!o.warehouseId ? (
              <Button
                size="sm"
                variant="outline"
                disabled={allocate.isPending}
                onClick={() => allocate.mutate(o.id)}
              >
                Allocate
              </Button>
            ) : null}
            {['confirmed', 'processing'].includes(o.status) && o.packingStatus !== 'completed' ? (
              <Button
                size="sm"
                variant="outline"
                disabled={startPack.isPending}
                onClick={() => startPack.mutate(o.id)}
              >
                {o.packingStatus === 'in_progress' ? 'Resume' : 'Start pack'}
              </Button>
            ) : null}
            {o.packingStatus === 'in_progress' || o.status === 'processing' ? (
              <Button
                size="sm"
                disabled={completePack.isPending}
                onClick={() => completePack.mutate(o.id)}
              >
                Complete pack
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" asChild>
              <Link href={`/orders/${o.id}`}>Open</Link>
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="Fulfillment"
        description="Packing queue, warehouse allocation, and shipment readiness"
      />
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
