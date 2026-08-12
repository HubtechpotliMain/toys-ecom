'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, GripVertical } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { ageGroupsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryErrorMessage } from '@/lib/api-client';
import type { AgeGroupDto } from '@repo/types';

const UNIT_OPTIONS = ['years', 'months'];

function AgeGroupForm({
  initial,
  onSave,
  onCancel,
  isPending,
}: {
  initial?: Partial<AgeGroupDto>;
  onSave: (data: Record<string, unknown>) => void;
  onCancel: () => void;
  isPending: boolean;
}) {
  const [form, setForm] = useState({
    name: initial?.name ?? '',
    slug: initial?.slug ?? '',
    description: initial?.description ?? '',
    minAge: initial?.minAge ?? 0,
    maxAge: initial?.maxAge ?? 3,
    unit: initial?.unit ?? 'years',
    imageUrl: initial?.imageUrl ?? '',
    mobileImageUrl: initial?.mobileImageUrl ?? '',
  });

  const autoSlug = (name: string) =>
    name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

  return (
    <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Name *</Label>
          <Input
            required
            value={form.name}
            onChange={(e) => {
              const name = e.target.value;
              setForm((f) => ({
                ...f,
                name,
                slug: f.slug || autoSlug(name),
              }));
            }}
            placeholder="e.g. 2-4 Years"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Slug *</Label>
          <Input
            required
            value={form.slug}
            onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
            placeholder="e.g. 2-4-years"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Min Age</Label>
          <Input
            type="number"
            min={0}
            value={form.minAge}
            onChange={(e) => setForm((f) => ({ ...f, minAge: Number(e.target.value) }))}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Max Age</Label>
          <Input
            type="number"
            min={0}
            value={form.maxAge}
            onChange={(e) => setForm((f) => ({ ...f, maxAge: Number(e.target.value) }))}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Unit</Label>
          <select
            value={form.unit}
            onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value as 'years' | 'months' }))}
            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
          >
            {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <Label className="text-xs">Description</Label>
        <Input
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          placeholder="Brief description"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Image URL (Desktop)</Label>
          <Input
            value={form.imageUrl}
            onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
            placeholder="https://…"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Mobile Image URL</Label>
          <Input
            value={form.mobileImageUrl}
            onChange={(e) => setForm((f) => ({ ...f, mobileImageUrl: e.target.value }))}
            placeholder="https://… (optional)"
          />
        </div>
      </div>

      <div className="flex gap-2 pt-1">
        <Button size="sm" onClick={() => onSave(form as Record<string, unknown>)} disabled={isPending}>
          {isPending ? 'Saving…' : (initial?.id ? 'Update' : 'Create')}
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

export default function AgeGroupsPage() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.content.ageGroups.all,
    queryFn: async () => {
      const res = await ageGroupsApi.list();
      return (res.data ?? []) as AgeGroupDto[];
    },
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.content.ageGroups.all });

  const createMutation = useMutation({
    mutationFn: (d: unknown) => ageGroupsApi.create(d),
    onSuccess: () => { invalidate(); setAdding(false); },
    onError: (e) => setError(getQueryErrorMessage(e)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: unknown }) => ageGroupsApi.update(id, data),
    onSuccess: () => { invalidate(); setEditingId(null); },
    onError: (e) => setError(getQueryErrorMessage(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => ageGroupsApi.delete(id),
    onSuccess: invalidate,
    onError: (e) => setError(getQueryErrorMessage(e)),
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  const groups = data ?? [];

  return (
    <>
      <PageHeader
        title="Age Groups"
        description="Manage 'Shop by Age' groups displayed on the storefront"
        actions={
          <Button onClick={() => setAdding(true)} disabled={adding}>
            <Plus className="mr-2 h-4 w-4" />Add Age Group
          </Button>
        }
      />

      {error && (
        <div className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
      )}

      <div className="space-y-3">
        {adding && (
          <AgeGroupForm
            onSave={(d) => createMutation.mutate(d)}
            onCancel={() => setAdding(false)}
            isPending={createMutation.isPending}
          />
        )}

        {isLoading ? (
          <div className="space-y-2">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : groups.length === 0 && !adding ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-16 text-center">
            <p className="text-lg font-semibold">No age groups yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Age groups appear in the &quot;Shop by Age&quot; section and at /explore/age/[slug].
            </p>
            <Button className="mt-4" onClick={() => setAdding(true)}>
              Create Age Group
            </Button>
          </div>
        ) : (
          <div className="divide-y rounded-xl border bg-card">
            {groups.map((group) => (
              <div key={group.id}>
                {editingId === group.id ? (
                  <div className="p-3">
                    <AgeGroupForm
                      initial={group}
                      onSave={(d) => updateMutation.mutate({ id: group.id, data: d })}
                      onCancel={() => setEditingId(null)}
                      isPending={updateMutation.isPending}
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-3 px-4 py-3">
                    <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground/40 cursor-grab" />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium">{group.name}</p>
                      <p className="text-xs text-muted-foreground">
                        /explore/age/{group.slug}
                        {group.minAge != null && group.maxAge != null && (
                          <> · {group.minAge}–{group.maxAge} {group.unit ?? 'years'}</>
                        )}
                      </p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button variant="ghost" size="icon" onClick={() => setEditingId(group.id)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost" size="icon"
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          if (confirm(`Delete "${group.name}"?`)) deleteMutation.mutate(group.id);
                        }}
                        disabled={deleteMutation.isPending}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
