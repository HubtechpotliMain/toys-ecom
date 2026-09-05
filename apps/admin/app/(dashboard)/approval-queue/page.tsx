'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@repo/ui/badge';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { ErrorState } from '@/components/error-state';
import { plmApi } from '@/lib/api';
import { getQueryClient } from '@/lib/query-client';

interface QueueRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  updatedAt: string;
}

const QUEUE_PAGE_SIZE = 25;

export default function ApprovalQueuePage() {
  const [selected, setSelected] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [pageIndex, setPageIndex] = useState(0);
  const queryClient = getQueryClient();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['plm', 'approval-queue', pageIndex + 1],
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const res = await plmApi.approvalQueue({ limit: QUEUE_PAGE_SIZE, page: pageIndex + 1 });
      // { data, meta: { total } } — the total drives server paging; the first
      // 50 rows used to be the only ones an approver could ever see.
      const payload = res.data as QueueRow[] | { data: QueueRow[]; meta?: { total?: number } } | undefined;
      if (Array.isArray(payload)) return { rows: payload, total: undefined as number | undefined };
      if (payload && Array.isArray(payload.data)) return { rows: payload.data, total: payload.meta?.total };
      return { rows: [] as QueueRow[], total: 0 };
    },
  });

  const bulkApprove = useMutation({
    mutationFn: () => plmApi.bulkApproval({ productIds: selected, action: 'approve', notes }),
    onSuccess: () => {
      setSelected([]);
      void queryClient.invalidateQueries({ queryKey: ['plm', 'approval-queue'] });
    },
  });

  const bulkReject = useMutation({
    mutationFn: () => plmApi.bulkApproval({ productIds: selected, action: 'reject', notes }),
    onSuccess: () => {
      setSelected([]);
      void queryClient.invalidateQueries({ queryKey: ['plm', 'approval-queue'] });
    },
  });

  const columns: ColumnDef<QueueRow>[] = [
    {
      id: 'select',
      header: '',
      cell: ({ row }) => (
        <input
          type="checkbox"
          checked={selected.includes(row.original.id)}
          onChange={(e) => {
            setSelected((prev) =>
              e.target.checked ? [...prev, row.original.id] : prev.filter((id) => id !== row.original.id),
            );
          }}
        />
      ),
    },
    {
      accessorKey: 'name',
      header: 'Product',
      cell: ({ row }) => (
        <Link href={`/products/${row.original.id}`} className="font-medium text-primary hover:underline">
          {row.original.name}
        </Link>
      ),
    },
    { accessorKey: 'slug', header: 'Slug' },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: () => <Badge variant="secondary">Pending review</Badge>,
    },
    {
      accessorKey: 'updatedAt',
      header: 'Updated',
      cell: ({ row }) => new Date(row.original.updatedAt).toLocaleString(),
    },
  ];

  return (
    <>
      <PageHeader title="Approval Queue" description="Review and approve products before publishing" />
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-lg">Bulk actions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Input className="max-w-md" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Review notes (optional)" />
          <Button disabled={!selected.length || bulkApprove.isPending} onClick={() => bulkApprove.mutate()}>
            Approve selected
          </Button>
          <Button variant="outline" disabled={!selected.length || bulkReject.isPending} onClick={() => bulkReject.mutate()}>
            Reject selected
          </Button>
        </CardContent>
      </Card>
      {isError ? <ErrorState error={error} onRetry={() => refetch()} /> : <DataTable columns={columns} data={data?.rows ?? []} loading={isLoading} pageSize={QUEUE_PAGE_SIZE} rowCount={data?.total} pageIndex={pageIndex} onPageChange={setPageIndex} emptyMessage="Nothing waiting for approval." />}
    </>
  );
}
