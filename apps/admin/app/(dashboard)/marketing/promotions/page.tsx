'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { marketingApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';

interface PromotionRow {
  id: string;
  name: string;
  slug: string;
  promotionType: string;
  discountType: string;
  discountValue: string;
  priority: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

const columns: ColumnDef<PromotionRow>[] = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'slug', header: 'Slug' },
  {
    accessorKey: 'promotionType',
    header: 'Type',
    cell: ({ row }) => (
      <Badge variant="outline">{row.original.promotionType.replace(/_/g, ' ')}</Badge>
    ),
  },
  {
    accessorKey: 'discountValue',
    header: 'Discount',
    cell: ({ row }) => `${row.original.discountValue}${row.original.discountType === 'percentage' ? '%' : ''}`,
  },
  { accessorKey: 'priority', header: 'Priority' },
  {
    accessorKey: 'isActive',
    header: 'Status',
    cell: ({ row }) => (
      <StatusBadge status={row.original.isActive ? 'active' : 'inactive'} />
    ),
  },
  {
    accessorKey: 'startsAt',
    header: 'Period',
    cell: ({ row }) => {
      const start = row.original.startsAt ? formatDate(row.original.startsAt) : '—';
      const end = row.original.endsAt ? formatDate(row.original.endsAt) : '—';
      return `${start} → ${end}`;
    },
  },
];

export default function MarketingPromotionsPage() {
  const [search, setSearch] = useState('');
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.marketing.promotions.list({ q: search }),
    queryFn: async () => {
      const res = await marketingApi.listPromotions({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as PromotionRow[];
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      marketingApi.updatePromotion(id, { isActive: !isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.marketing.promotions.all }),
    onError: (err: unknown) => toast.error(`Could not update promotion — ${getQueryErrorMessage(err)}`),
  });

  return (
    <>
      <PageHeader
        title="Promotions"
        description="Flash sales, festival offers, seasonal campaigns, and time-bound discounts"
        actions={
          <Button disabled title="Create form coming soon">
            Create Promotion
          </Button>
        }
      />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search promotions..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable
          columns={[
            ...columns,
            {
              id: 'actions',
              header: '',
              cell: ({ row }) => (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleMutation.mutate({ id: row.original.id, isActive: row.original.isActive })}
                >
                  {row.original.isActive ? 'Deactivate' : 'Activate'}
                </Button>
              ),
            },
          ]}
          data={data ?? []}
          loading={isLoading}
        />
      )}
    </>
  );
}
