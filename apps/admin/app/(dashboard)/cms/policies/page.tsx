'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { POLICY_TYPES, POLICY_TYPE_LABELS, policyPublicPath, type PolicyType } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { CmsRichTextEditor } from '@/components/cms/cms-rich-text-editor';
import { ContentPreview } from '@/components/cms/content-preview';
import { PublishingControls } from '@/components/cms/publishing-controls';
import { SlugField } from '@/components/cms/slug-field';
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
  type: 'privacy' as PolicyType,
  title: '',
  slug: '',
  content: '',
  isActive: false,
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
    { accessorKey: 'title', header: 'Title' },
    {
      accessorKey: 'slug',
      header: 'Public URL',
      cell: ({ row }) => (
        <span className="font-mono text-xs">{policyPublicPath(row.original.slug)}</span>
      ),
    },
    {
      accessorKey: 'type',
      header: 'Type',
      cell: ({ row }) => <Badge variant="outline">{row.original.type}</Badge>,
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
      cell: ({ row }) => (
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setEditingId(row.original.id);
              setForm({
                type: (POLICY_TYPES.includes(row.original.type as PolicyType)
                  ? row.original.type
                  : 'custom') as PolicyType,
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
                  `Delete "${row.original.title}"? This legal page will no longer be available.`,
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

  const publicUrl = form.slug ? policyPublicPath(form.slug) : undefined;

  return (
    <>
      <PageHeader
        title="Policies"
        description="Legal documents — privacy, terms, shipping, returns. Published policies appear at /policies/[slug]."
      />

      <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_420px]">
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

        <div className="space-y-4">
          <Card className="h-fit">
            <CardHeader>
              <CardTitle className="text-base">{editingId ? 'Edit policy' : 'New policy'}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label>Type</Label>
                <select
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={form.type}
                  onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as PolicyType }))}
                >
                  {POLICY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {POLICY_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Title</Label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                />
              </div>
              <SlugField
                title={form.title}
                slug={form.slug}
                onSlugChange={(slug) => setForm((f) => ({ ...f, slug }))}
                publicPathPrefix="/policies"
              />
              <div className="space-y-1">
                <Label>Content</Label>
                <CmsRichTextEditor
                  value={form.content}
                  onChange={(content) => setForm((f) => ({ ...f, content }))}
                  mediaUsage={
                    editingId
                      ? { entityType: 'policy', entityId: editingId, field: 'content' }
                      : undefined
                  }
                  minHeight="220px"
                />
              </div>
              <PublishingControls
                kind="policy"
                isActive={form.isActive}
                publicUrl={publicUrl}
                onPublish={() => setForm((f) => ({ ...f, isActive: true }))}
                onUnpublish={() => setForm((f) => ({ ...f, isActive: false }))}
              />
              <div className="flex gap-2 pt-2">
                <Button
                  disabled={!form.title || !form.content || saveMutation.isPending}
                  onClick={() => saveMutation.mutate()}
                >
                  {saveMutation.isPending ? 'Saving…' : editingId ? 'Save changes' : 'Create policy'}
                </Button>
                {editingId ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setEditingId(null);
                      setForm(emptyForm);
                    }}
                  >
                    Cancel
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          {form.content ? (
            <ContentPreview title={form.title} html={form.content} eyebrow="Preview" />
          ) : null}
        </div>
      </div>
    </>
  );
}
