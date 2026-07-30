'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { BannerSlotDto } from '@repo/types';
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Switch } from '@repo/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { bannerSlotsApi, settingsApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';

const POSITION_LABELS: Record<string, string> = {
  hero: 'Hero',
  after_hero_animation: 'After Hero Animation',
  after_train_arrival: 'After Train Arrival',
  before_categories: 'Before Categories',
  after_categories: 'After Categories',
  before_featured_products: 'Before Featured Products',
  after_featured_products: 'After Featured Products',
  before_collections: 'Before Collections',
  after_collections: 'After Collections',
  before_brands: 'Before Brands',
  after_brands: 'After Brands',
  footer: 'Footer',
  custom: 'Custom',
};

export default function BannersPage() {
  const queryClient = getQueryClient();
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.banners.list({ q: search }),
    queryFn: async () => {
      const res = await bannerSlotsApi.list({ q: search || undefined });
      return (res.data ?? []) as BannerSlotDto[];
    },
  });

  const settingsQuery = useQuery({
    queryKey: queryKeys.banners.trainSettings,
    queryFn: async () => {
      const res = await settingsApi.get();
      const rows = Array.isArray(res.data) ? res.data : [];
      const enabled = rows.find(
        (r: { key?: string }) => r.key === 'homepage.trainAnimation.enabled',
      ) as { key: string; value: string } | undefined;
      return enabled?.value !== 'false';
    },
  });

  const trainMutation = useMutation({
    mutationFn: (enabled: boolean) =>
      settingsApi.update({
        key: 'homepage.trainAnimation.enabled',
        value: enabled ? 'true' : 'false',
        type: 'boolean',
        isPublic: true,
        description: 'When true, homepage train arrival animation plays before train-synced banners',
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.banners.trainSettings });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => bannerSlotsApi.delete(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.banners.all });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => bannerSlotsApi.duplicate(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.banners.all });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'inactive' }) =>
      bannerSlotsApi.update(id, { status }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.banners.all });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const columns: ColumnDef<BannerSlotDto>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: 'Slot',
        cell: ({ row }) => (
          <Link href={`/banners/${row.original.id}/edit`} className="font-medium hover:underline">
            {row.original.name}
          </Link>
        ),
      },
      {
        accessorKey: 'position',
        header: 'Position',
        cell: ({ row }) => POSITION_LABELS[row.original.position] ?? row.original.position,
      },
      { accessorKey: 'layout', header: 'Layout' },
      {
        id: 'items',
        header: 'Items',
        cell: ({ row }) => row.original.itemCount ?? row.original.items?.length ?? 0,
      },
      {
        accessorKey: 'priority',
        header: 'Priority',
      },
      {
        id: 'train',
        header: 'Train sync',
        cell: ({ row }) => (row.original.enableTrainSync ? 'Yes' : 'No'),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() =>
              toggleMutation.mutate({
                id: row.original.id,
                status: row.original.status === 'active' ? 'inactive' : 'active',
              })
            }
          >
            <StatusBadge status={row.original.status === 'active' ? 'active' : 'inactive'} />
          </button>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            <Button variant="ghost" size="icon" asChild>
              <Link href={`/banners/${row.original.id}/edit`} aria-label="Edit">
                <Pencil className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => duplicateMutation.mutate(row.original.id)}
              aria-label="Duplicate"
            >
              <Copy className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                if (confirm('Delete this banner slot?')) deleteMutation.mutate(row.original.id);
              }}
              aria-label="Delete"
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        ),
      },
    ],
    [deleteMutation, duplicateMutation, toggleMutation],
  );

  return (
    <>
      <PageHeader
        title="Banner Management"
        description="Create homepage banner slots and creatives — positions, layouts, and train sync"
        actions={
          <Button asChild>
            <Link href="/banners/new">
              <Plus className="mr-2 h-4 w-4" />
              New slot
            </Link>
          </Button>
        }
      />

      <Card className="mb-6">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Train Arrival Animation</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            When enabled, train-synced banners wait until the hero train parks. When disabled, hero
            banners show immediately.
          </p>
          <Switch
            checked={settingsQuery.data ?? true}
            onCheckedChange={(v) => trainMutation.mutate(v)}
            disabled={trainMutation.isPending || settingsQuery.isLoading}
          />
        </CardContent>
      </Card>

      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search slots..." />
      </div>
      {actionError ? <p className="mb-4 text-sm text-destructive">{actionError}</p> : null}
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
