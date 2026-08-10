'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@repo/ui/button';
import { reviewsApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';
import { toast } from 'sonner';

interface ReviewRow {
  id: string;
  productName: string;
  customerName: string | null;
  rating: number;
  title: string | null;
  comment: string;
  status: string;
  createdAt: string;
}

export default function ReviewsPage() {
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.reviews.list({ pending: true }),
    queryFn: async () => {
      const res = await reviewsApi.listPending();
      return (res.data ?? []) as ReviewRow[];
    },
  });

  const moderate = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      reviewsApi.moderate(id, status),
    onSuccess: (_, { status }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.reviews.all });
      toast.success(`Review ${status}`);
    },
    onError: (err: unknown) => {
      toast.error(`Moderation failed — ${getQueryErrorMessage(err)}`);
    },
  });

  const columns: ColumnDef<ReviewRow>[] = [
    { accessorKey: 'productName', header: 'Product' },
    {
      accessorKey: 'customerName',
      header: 'Customer',
      cell: ({ row }) => row.original.customerName ?? '—',
    },
    { accessorKey: 'rating', header: 'Rating' },
    { accessorKey: 'title', header: 'Title' },
    {
      accessorKey: 'comment',
      header: 'Comment',
      cell: ({ row }) => (
        <span className="line-clamp-2 max-w-xs text-sm">{row.original.comment}</span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: 'createdAt',
      header: 'Date',
      cell: ({ row }) => formatDate(row.original.createdAt),
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => (
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={() => moderate.mutate({ id: row.original.id, status: 'approved' })}
            disabled={moderate.isPending}
          >
            Approve
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => moderate.mutate({ id: row.original.id, status: 'rejected' })}
            disabled={moderate.isPending}
          >
            Reject
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Reviews" description="Moderate pending customer product reviews" />
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
