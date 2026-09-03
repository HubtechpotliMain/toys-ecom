'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { cmsExperienceApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';

interface PageRow {
  id: string;
  title: string;
  slug: string;
  pageType: string;
  status: string;
  locale: string;
  isPublished: boolean;
  version: number;
  updatedAt: string;
}

const columns: ColumnDef<PageRow>[] = [
  {
    accessorKey: 'title',
    header: 'Title',
    cell: ({ row }) => (
      <Link href={`/cms/pages/${row.original.id}`} className="font-medium hover:underline">
        {row.original.title}
      </Link>
    ),
  },
  { accessorKey: 'slug', header: 'Slug' },
  {
    accessorKey: 'pageType',
    header: 'Type',
    cell: ({ row }) => <Badge variant="outline">{row.original.pageType}</Badge>,
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <StatusBadge status={row.original.isPublished ? 'active' : row.original.status} />
    ),
  },
  { accessorKey: 'locale', header: 'Locale' },
  { accessorKey: 'version', header: 'Ver' },
  {
    accessorKey: 'updatedAt',
    header: 'Updated',
    cell: ({ row }) => formatDate(row.original.updatedAt),
  },
];

export default function CmsPagesPage() {
  const [search, setSearch] = useState('');
  // Every mutation on this page previously failed silently: none had an
  // onError, so a rejected publish just re-enabled the button as if nothing
  // had been attempted.
  const [actionError, setActionError] = useState<string | null>(null);
  const qc = useQueryClient();
  const router = useRouter();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.cms.pages.list({ q: search }),
    queryFn: async () => {
      const res = await cmsExperienceApi.listPages({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as PageRow[];
    },
  });

  const publishMutation = useMutation({
    mutationFn: (id: string) => cmsExperienceApi.publishPage(id),
    onSuccess: () => {
      setActionError(null);
      void qc.invalidateQueries({ queryKey: queryKeys.cms.pages.all });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const unpublishMutation = useMutation({
    mutationFn: (id: string) => cmsExperienceApi.unpublishPage(id),
    onSuccess: () => {
      setActionError(null);
      void qc.invalidateQueries({ queryKey: queryKeys.cms.pages.all });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      cmsExperienceApi.createPage({
        title: 'New Page',
        pageType: 'custom',
        content: '<p>Start editing this page.</p>',
        blocks: [
          {
            id: 'blk_1',
            componentKey: 'rich_text',
            props: { html: '<p>Start editing this page.</p>' },
            sortOrder: 0,
          },
        ],
      }),
    onSuccess: (res) => {
      setActionError(null);
      void qc.invalidateQueries({ queryKey: queryKeys.cms.pages.all });
      const created = res.data as { id?: string } | null;
      if (created?.id) router.push(`/cms/pages/${created.id}`);
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  return (
    <>
      <PageHeader
        title="Pages"
        description="Component-driven pages with visual builder. Legal policies belong in CMS → Policies, not here."
        actions={
          <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Creating…' : 'Create Page'}
          </Button>
        }
      />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search pages..." />
        {actionError ? (
          <p className="mt-2 text-sm text-destructive" role="alert">
            {actionError}
          </p>
        ) : null}
      </div>
      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <DataTable
          columns={[
            ...columns,
            {
              id: 'actions',
              header: '',
              cell: ({ row }) => (
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={`/cms/pages/${row.original.id}`}>Edit</Link>
                  </Button>
                  {/* Disabled while this row's own request is in flight. These
                      had no guard at all, so a double-click sent two publishes. */}
                  {row.original.isPublished ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={
                        unpublishMutation.isPending &&
                        unpublishMutation.variables === row.original.id
                      }
                      onClick={() => unpublishMutation.mutate(row.original.id)}
                    >
                      {unpublishMutation.isPending &&
                      unpublishMutation.variables === row.original.id
                        ? 'Working…'
                        : 'Unpublish'}
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={
                        publishMutation.isPending && publishMutation.variables === row.original.id
                      }
                      onClick={() => publishMutation.mutate(row.original.id)}
                    >
                      {publishMutation.isPending && publishMutation.variables === row.original.id
                        ? 'Publishing…'
                        : 'Publish'}
                    </Button>
                  )}
                </div>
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
