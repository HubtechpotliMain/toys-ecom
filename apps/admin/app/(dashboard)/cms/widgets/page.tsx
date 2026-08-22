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
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { cmsExperienceApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';

interface WidgetRow {
  id: string;
  name: string;
  slug: string;
  widgetType: string;
  placement: string;
  sortOrder: number;
  isActive: boolean;
}

const emptyForm = {
  name: '',
  slug: '',
  widgetType: 'announcement_bar',
  placement: 'global',
  sortOrder: 0,
  isActive: true,
  config: '{}',
};

export default function CmsWidgetsPage() {
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cms.widgets,
    queryFn: async () => {
      const res = await cmsExperienceApi.listWidgets();
      return (res.data ?? []) as WidgetRow[];
    },
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      let config: Record<string, unknown> = {};
      try {
        config = JSON.parse(form.config || '{}') as Record<string, unknown>;
      } catch {
        throw new Error('Config must be valid JSON');
      }
      const payload = {
        name: form.name,
        slug: form.slug || form.name.toLowerCase().replace(/\s+/g, '-'),
        widgetType: form.widgetType,
        placement: form.placement,
        sortOrder: form.sortOrder,
        isActive: form.isActive,
        config,
      };
      return editingId
        ? cmsExperienceApi.updateWidget(editingId, payload)
        : cmsExperienceApi.createWidget(payload);
    },
    onSuccess: () => {
      setForm(emptyForm);
      setEditingId(null);
      void qc.invalidateQueries({ queryKey: queryKeys.cms.widgets });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => cmsExperienceApi.deleteWidget(id),
    onSuccess: () => {
      setActionError(null);
      qc.invalidateQueries({ queryKey: queryKeys.cms.widgets });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const columns: ColumnDef<WidgetRow>[] = [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'slug', header: 'Slug' },
    {
      accessorKey: 'widgetType',
      header: 'Type',
      cell: ({ row }) => <Badge variant="outline">{row.original.widgetType}</Badge>,
    },
    { accessorKey: 'placement', header: 'Placement' },
    {
      accessorKey: 'isActive',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.isActive ? 'active' : 'inactive'} />,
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
                name: row.original.name,
                slug: row.original.slug,
                widgetType: row.original.widgetType,
                placement: row.original.placement,
                sortOrder: row.original.sortOrder,
                isActive: row.original.isActive,
                config: '{}',
              });
            }}
          >
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (window.confirm(`Delete widget "${row.original.name}"?`)) {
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
      <PageHeader title="Widgets" description="Reusable storefront widgets and placements" />

      <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div>
          {actionError ? <p className="mb-2 text-sm text-destructive">{actionError}</p> : null}
          {isError ? (
            <ErrorState onRetry={() => refetch()} />
          ) : (
            <DataTable columns={columns} data={data ?? []} loading={isLoading} />
          )}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">{editingId ? 'Edit widget' : 'New widget'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label>Name</Label>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Type</Label>
              <Input
                value={form.widgetType}
                onChange={(e) => setForm((f) => ({ ...f, widgetType: e.target.value }))}
                placeholder="announcement_bar"
              />
            </div>
            <div className="space-y-1">
              <Label>Placement</Label>
              <Input
                value={form.placement}
                onChange={(e) => setForm((f) => ({ ...f, placement: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Config (JSON)</Label>
              <textarea
                className="min-h-[100px] w-full rounded-md border bg-background px-3 py-2 font-mono text-xs"
                value={form.config}
                onChange={(e) => setForm((f) => ({ ...f, config: e.target.value }))}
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
            <div className="flex gap-2">
              <Button disabled={!form.name || saveMutation.isPending} onClick={() => saveMutation.mutate()}>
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
            {saveMutation.isError && (
              <p className="text-xs text-destructive">{(saveMutation.error as Error).message}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
