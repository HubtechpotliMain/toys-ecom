'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { cmsExperienceApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';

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

const emptyForm = {
  type: 'shipping',
  title: '',
  slug: '',
  content: '',
  isActive: true,
};

export default function CmsPoliciesPage() {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [actionError, setActionError] = useState<string | null>(null);
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cms.policies.list({ q: search }),
    queryFn: async () => {
      const res = await cmsExperienceApi.listPolicies({ q: search || undefined });
      return (res.data ?? []) as PolicyRow[];
    },
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      editingId
        ? cmsExperienceApi.updatePolicy(editingId, form)
        : cmsExperienceApi.createPolicy(form),
    onSuccess: () => {
      setForm(emptyForm);
      setEditingId(null);
      void qc.invalidateQueries({ queryKey: queryKeys.cms.policies.all });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => cmsExperienceApi.deletePolicy(id),
    onSuccess: () => {
      setActionError(null);
      qc.invalidateQueries({ queryKey: queryKeys.cms.policies.all });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const columns: ColumnDef<PolicyRow>[] = [
    { accessorKey: 'title', header: 'Title' },
    { accessorKey: 'slug', header: 'Slug' },
    {
      accessorKey: 'type',
      header: 'Type',
      cell: ({ row }) => <Badge variant="outline">{row.original.type}</Badge>,
    },
    { accessorKey: 'version', header: 'Ver' },
    {
      accessorKey: 'isActive',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.isActive ? 'active' : 'inactive'} />,
    },
    {
      accessorKey: 'updatedAt',
      header: 'Updated',
      cell: ({ row }) => formatDate(row.original.updatedAt),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setEditingId(row.original.id);
              setForm({
                type: row.original.type,
                title: row.original.title,
                slug: row.original.slug,
                content: row.original.content,
                isActive: row.original.isActive,
              });
            }}
          >
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (
                window.confirm(
                  `Delete the "${row.original.title}" policy page? This is a legal/customer-facing page (e.g. shipping, returns, privacy) — this cannot be undone.`,
                )
              ) {
                deleteMutation.mutate(row.original.id);
              }
            }}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Policies"
        description="Legal and store policies (shipping, returns, privacy, etc.)"
      />

      <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_380px]">
        <div>
          <div className="mb-4">
            <SearchInput value={search} onChange={setSearch} placeholder="Search policies…" />
            {actionError ? <p className="mt-2 text-sm text-destructive">{actionError}</p> : null}
          </div>
          {isError ? (
            <ErrorState onRetry={() => refetch()} />
          ) : (
            <DataTable columns={columns} data={data ?? []} loading={isLoading} />
          )}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">{editingId ? 'Edit policy' : 'New policy'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label>Type</Label>
              <Input
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                placeholder="shipping | returns | privacy | terms"
              />
            </div>
            <div className="space-y-1">
              <Label>Title</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Slug</Label>
              <Input
                value={form.slug}
                onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                placeholder="auto from title if empty"
              />
            </div>
            <div className="space-y-1">
              <Label>Content (HTML)</Label>
              <textarea
                className="min-h-[160px] w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={form.content}
                onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              />
              Active
            </label>
            <div className="flex gap-2 pt-2">
              <Button
                disabled={!form.title || !form.content || saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
              >
                {saveMutation.isPending ? 'Saving…' : editingId ? 'Update' : 'Create'}
              </Button>
              {editingId && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditingId(null);
                    setForm(emptyForm);
                  }}
                >
                  Cancel
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
