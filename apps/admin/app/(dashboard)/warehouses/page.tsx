'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { ErrorState } from '@/components/error-state';
import { warehouseApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface WarehouseRow {
  id: string;
  name: string;
  code: string;
  warehouseType: string;
  city: string | null;
  status: string;
  isDefault: boolean;
  priority: number;
}

const columns: ColumnDef<WarehouseRow>[] = [
  { accessorKey: 'code', header: 'Code' },
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'warehouseType', header: 'Type' },
  { accessorKey: 'city', header: 'City' },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <Badge variant={row.original.status === 'active' ? 'secondary' : 'outline'}>
        {row.original.status}
      </Badge>
    ),
  },
  {
    accessorKey: 'isDefault',
    header: 'Default',
    cell: ({ row }) => (row.original.isDefault ? <Badge>Default</Badge> : null),
  },
];

export default function WarehousesPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.warehouses.list({}),
    queryFn: async () => {
      const res = await warehouseApi.list();
      return (res.data ?? []) as WarehouseRow[];
    },
  });

  return (
    <>
      <PageHeader title="Warehouses" description="Manage fulfillment centers and storage locations" />
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
