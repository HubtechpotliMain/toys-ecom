'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, GripVertical, ChevronUp, ChevronDown } from 'lucide-react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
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
    minAge: initial?.minAge ?? null,
    maxAge: initial?.maxAge ?? null,
    unit: initial?.unit ?? 'years',
    imageUrl: initial?.imageUrl ?? '',
    mobileImageUrl: initial?.mobileImageUrl ?? '',
  });
  const [ageError, setAgeError] = useState<string | null>(null);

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
          <Label className="text-xs">Min Age *</Label>
          <Input
            required
            type="number"
            min={0}
            placeholder="e.g. 0"
            value={form.minAge ?? ''}
            onChange={(e) =>
              setForm((f) => ({ ...f, minAge: e.target.value === '' ? null : Number(e.target.value) }))
            }
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Max Age *</Label>
          <Input
            required
            type="number"
            min={0}
            placeholder="e.g. 3"
            value={form.maxAge ?? ''}
            onChange={(e) =>
              setForm((f) => ({ ...f, maxAge: e.target.value === '' ? null : Number(e.target.value) }))
            }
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

      {ageError && <p className="text-xs text-destructive">{ageError}</p>}

      <div className="flex gap-2 pt-1">
        <Button
          size="sm"
          onClick={() => {
            if (form.minAge === null || form.maxAge === null) {
              setAgeError('Min Age and Max Age are required — every age group needs its own range.');
              return;
            }
            if (form.minAge > form.maxAge) {
              setAgeError('Min Age cannot be greater than Max Age.');
              return;
            }
            setAgeError(null);
            onSave(form as Record<string, unknown>);
          }}
          disabled={isPending}
        >
          {isPending ? 'Saving…' : (initial?.id ? 'Update' : 'Create')}
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

function SortableAgeGroupRow({
  group,
  isFirst,
  isLast,
  onMove,
  onEdit,
  onDelete,
  deletePending,
}: {
  group: AgeGroupDto;
  isFirst: boolean;
  isLast: boolean;
  onMove: (id: string, direction: -1 | 1) => void;
  onEdit: (id: string) => void;
  onDelete: (group: AgeGroupDto) => void;
  deletePending: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: group.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 px-4 py-3 ${isDragging ? 'relative z-10 bg-card opacity-90 shadow-lift' : ''}`}
    >
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          className="cursor-grab touch-none text-muted-foreground/40"
          aria-label={`Drag to reorder ${group.name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <div className="flex flex-col">
          <button
            type="button"
            className="text-muted-foreground/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-20"
            aria-label={`Move ${group.name} up`}
            disabled={isFirst}
            onClick={() => onMove(group.id, -1)}
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className="text-muted-foreground/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-20"
            aria-label={`Move ${group.name} down`}
            disabled={isLast}
            onClick={() => onMove(group.id, 1)}
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{group.name}</p>
        <p className="text-xs text-muted-foreground">
          /explore/age/{group.slug}
          {group.minAge != null && (
            <> · {group.minAge}{group.maxAge != null ? `–${group.maxAge}` : '+'} {group.unit ?? 'years'}</>
          )}
        </p>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button variant="ghost" size="icon" onClick={() => onEdit(group.id)}>
          <Pencil className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant="ghost" size="icon"
          className="text-destructive hover:text-destructive"
          onClick={() => onDelete(group)}
          disabled={deletePending}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export default function AgeGroupsPage() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [orderedGroups, setOrderedGroups] = useState<AgeGroupDto[]>([]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.content.ageGroups.all,
    queryFn: async () => {
      const res = await ageGroupsApi.list();
      return (res.data ?? []) as AgeGroupDto[];
    },
  });

  useEffect(() => {
    setOrderedGroups(data ?? []);
  }, [data]);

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

  const reorderMutation = useMutation({
    mutationFn: (ids: string[]) => ageGroupsApi.reorder(ids),
    onError: (e) => {
      setError(getQueryErrorMessage(e));
      setOrderedGroups(data ?? []);
    },
    onSuccess: invalidate,
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function commitOrder(next: AgeGroupDto[]) {
    setOrderedGroups(next);
    reorderMutation.mutate(next.map((g) => g.id));
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = orderedGroups.findIndex((g) => g.id === active.id);
    const newIndex = orderedGroups.findIndex((g) => g.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    commitOrder(arrayMove(orderedGroups, oldIndex, newIndex));
  }

  function onMove(id: string, direction: -1 | 1) {
    const index = orderedGroups.findIndex((g) => g.id === id);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= orderedGroups.length) return;
    commitOrder(arrayMove(orderedGroups, index, targetIndex));
  }

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  const groups = orderedGroups;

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
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={groups.map((g) => g.id)} strategy={verticalListSortingStrategy}>
              <div className="divide-y rounded-xl border bg-card">
                {groups.map((group, index) =>
                  editingId === group.id ? (
                    <div key={group.id} className="p-3">
                      <AgeGroupForm
                        initial={group}
                        onSave={(d) => updateMutation.mutate({ id: group.id, data: d })}
                        onCancel={() => setEditingId(null)}
                        isPending={updateMutation.isPending}
                      />
                    </div>
                  ) : (
                    <SortableAgeGroupRow
                      key={group.id}
                      group={group}
                      isFirst={index === 0}
                      isLast={index === groups.length - 1}
                      onMove={onMove}
                      onEdit={setEditingId}
                      onDelete={(g) => {
                        if (confirm(`Delete "${g.name}"?`)) deleteMutation.mutate(g.id);
                      }}
                      deletePending={deleteMutation.isPending}
                    />
                  ),
                )}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>
    </>
  );
}
