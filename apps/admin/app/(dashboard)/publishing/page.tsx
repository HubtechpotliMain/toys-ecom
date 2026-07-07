'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { ErrorState } from '@/components/error-state';
import { plmApi } from '@/lib/api';

interface ScheduleRow {
  schedule: { id: string; action: string; scheduledAt: string; status: string };
  productName: string;
  productSlug: string;
}

export default function PublishingPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['plm', 'publishing-queue'],
    queryFn: async () => {
      const res = await plmApi.publishingQueue();
      return (res.data ?? []) as ScheduleRow[];
    },
  });

  const columns: ColumnDef<ScheduleRow>[] = [
    { accessorKey: 'productName', header: 'Product' },
    { accessorKey: 'schedule.action', header: 'Action' },
    {
      accessorKey: 'schedule.scheduledAt',
      header: 'Scheduled at',
      cell: ({ row }) => new Date(row.original.schedule.scheduledAt).toLocaleString(),
    },
    {
      accessorKey: 'schedule.status',
      header: 'Status',
      cell: ({ row }) => <Badge variant="secondary">{row.original.schedule.status}</Badge>,
    },
  ];

  return (
    <>
      <PageHeader title="Publishing" description="Scheduled publish and unpublish jobs" />
      {isError ? <ErrorState onRetry={() => refetch()} /> : <DataTable columns={columns} data={data ?? []} loading={isLoading} />}
      <p className="mt-4 text-sm text-muted-foreground">
        Manage individual products from the <Link href="/products" className="text-primary hover:underline">products list</Link>.
      </p>
    </>
  );
}
