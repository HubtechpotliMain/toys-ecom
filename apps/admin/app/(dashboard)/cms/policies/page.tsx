'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { POLICY_TYPE_LABELS, policyPublicPath, type PolicyType } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { cmsExperienceApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';
import { cn } from '@/lib/utils';

interface PolicyRow {
  id: string;
  type: string;
  title: string;
  slug: string;
  content: string;
  version: number;
  isActive: boolean;
  updatedAt: string;
}

type StatusFilter = 'all' | 'published' | 'unpublished';

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'unpublished', label: 'Unpublished' },
];

/**
 * Policies index.
 *
 * The editor used to live in a 420px card beside this table, which is why
 * writing a legal document here was painful. Editing now happens on its own
 * route; this page is a list, and nothing more.
 */
export default function CmsPoliciesPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cms.policies.list({ q: search }),
    // Forward TanStack's abort signal so a superseded search request is
    // actually cancelled instead of running to completion in the background.
    queryFn: async ({ signal }) => {
      const res = await cmsExperienceApi.listPolicies({ q: search || undefined }, { signal });
      return (res.data ?? []) as PolicyRow[];
    },
  });

  const rows = useMemo(() => {
    const all = data ?? [];
    if (status === 'published') return all.filter((p) => p.isActive);
    if (status === 'unpublished') return all.filter((p) => !p.isActive);
    return all;
  }, [data, status]);

  const publishMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: boolean }) =>
      next ? cmsExperienceApi.publishPolicy(id) : cmsExperienceApi.unpublishPolicy(id),
    onSuccess: () => {
      setActionError(null);
      void qc.invalidateQueries({ queryKey: queryKeys.cms.policies.all });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => cmsExperienceApi.deletePolicy(id),
    onSuccess: () => {
      setActionError(null);
      void qc.invalidateQueries({ queryKey: queryKeys.cms.policies.all });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const columns: ColumnDef<PolicyRow>[] = [
    {
      accessorKey: 'title',
      header: 'Title',
      cell: ({ row }) => (
        <button
          type="button"
          className="text-left font-medium hover:underline"
          onClick={() => router.push(`/cms/policies/${row.original.id}`)}
        >
          {row.original.title}
        </button>
      ),
    },
    {
      accessorKey: 'slug',
      header: 'Public URL',
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {policyPublicPath(row.original.slug)}
        </span>
      ),
    },
    {
      accessorKey: 'type',
      header: 'Type',
      cell: ({ row }) => (
        <Badge variant="outline">
          {POLICY_TYPE_LABELS[row.original.type as PolicyType] ?? row.original.type}
        </Badge>
      ),
    },
    { accessorKey: 'version', header: 'Ver' },
    {
      accessorKey: 'isActive',
      header: 'Status',
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? 'default' : 'secondary'}>
          {row.original.isActive ? 'Published' : 'Unpublished'}
        </Badge>
      ),
    },
    {
      accessorKey: 'updatedAt',
      header: 'Updated',
      cell: ({ row }) => formatDate(row.original.updatedAt),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => {
        const busy = publishMutation.isPending && publishMutation.variables?.id === row.original.id;
        return (
          <div className="flex justify-end gap-1">
            <Button variant="ghost" size="sm" onClick={() => router.push(`/cms/policies/${row.original.id}`)}>
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              // Disabled while its own request is in flight — the old buttons had
              // no guard at all, so a double-click sent two mutations.
              disabled={busy}
              onClick={() =>
                publishMutation.mutate({ id: row.original.id, next: !row.original.isActive })
              }
            >
              {busy ? '…' : row.original.isActive ? 'Unpublish' : 'Publish'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `Delete "${row.original.title}"? This legal page will no longer be available at ${policyPublicPath(row.original.slug)}.`,
                  )
                ) {
                  deleteMutation.mutate(row.original.id);
                }
              }}
            >
              Delete
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="Policies"
        description="Legal documents — privacy, terms, shipping, returns. Published policies appear at /policies/[slug]."
        actions={
          <Button onClick={() => router.push('/cms/policies/new')}>
            <Plus className="mr-2 h-4 w-4" />
            New policy
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search policies…" />
        <div className="flex items-center gap-1 rounded-md border p-0.5" role="group" aria-label="Filter by status">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={status === f.value}
              onClick={() => setStatus(f.value)}
              className={cn(
                'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                status === f.value
                  ? 'bg-secondary text-secondary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {actionError ? (
        <p className="mb-3 text-sm text-destructive" role="alert">
          {actionError}
        </p>
      ) : null}

      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={rows} loading={isLoading} />
      )}
    </>
  );
}
