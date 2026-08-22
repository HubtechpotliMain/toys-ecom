'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Button } from '@repo/ui/button';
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

interface FaqRow {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  sortOrder: number;
  isActive: boolean;
}

const emptyForm = { question: '', answer: '', category: '', sortOrder: 0, isActive: true };

export default function CmsFaqsPage() {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [actionError, setActionError] = useState<string | null>(null);
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cms.faqs.list({ q: search }),
    queryFn: async () => {
      const res = await cmsExperienceApi.listFaqs({ q: search || undefined });
      return (res.data ?? []) as FaqRow[];
    },
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      editingId
        ? cmsExperienceApi.updateFaq(editingId, form)
        : cmsExperienceApi.createFaq(form),
    onSuccess: () => {
      setForm(emptyForm);
      setEditingId(null);
      void qc.invalidateQueries({ queryKey: queryKeys.cms.faqs.all });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => cmsExperienceApi.deleteFaq(id),
    onSuccess: () => {
      setActionError(null);
      qc.invalidateQueries({ queryKey: queryKeys.cms.faqs.all });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const columns: ColumnDef<FaqRow>[] = [
    { accessorKey: 'question', header: 'Question' },
    { accessorKey: 'category', header: 'Category', cell: ({ row }) => row.original.category ?? '—' },
    { accessorKey: 'sortOrder', header: 'Order' },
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
                question: row.original.question,
                answer: row.original.answer,
                category: row.original.category ?? '',
                sortOrder: row.original.sortOrder,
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
              if (window.confirm(`Delete this FAQ ("${row.original.question}")?`)) {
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
      <PageHeader title="FAQs" description="Storefront FAQ entries managed from the CMS" />

      <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div>
          <div className="mb-4">
            <SearchInput value={search} onChange={setSearch} placeholder="Search FAQs…" />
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
            <CardTitle className="text-base">{editingId ? 'Edit FAQ' : 'New FAQ'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label>Question</Label>
              <Input
                value={form.question}
                onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Answer</Label>
              <textarea
                className="min-h-[100px] w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={form.answer}
                onChange={(e) => setForm((f) => ({ ...f, answer: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Category</Label>
              <Input
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Sort order</Label>
              <Input
                type="number"
                value={form.sortOrder}
                onChange={(e) => setForm((f) => ({ ...f, sortOrder: Number(e.target.value) || 0 }))}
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
                disabled={!form.question || !form.answer || saveMutation.isPending}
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
