'use client';

import { useState } from 'react';
import Link from 'next/link';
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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  ArrowLeft,
  ExternalLink,
  GripVertical,
  Megaphone,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { FormCheckbox, FormInput } from '@/components/forms';
import { announcementBarApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';

interface AnnouncementRow {
  id: string;
  message: string;
  linkUrl: string | null;
  openInNewTab: boolean;
  isActive: boolean;
  sortOrder: number;
}

interface FormValues {
  message: string;
  linkUrl: string;
  openInNewTab: boolean;
  isActive: boolean;
}

function SortableRow({
  item,
  onEdit,
  onDelete,
  onToggle,
  isDeleting,
  isToggling,
}: {
  item: AnnouncementRow;
  onEdit: (item: AnnouncementRow) => void;
  onDelete: (id: string) => void;
  onToggle: (id: string, isActive: boolean) => void;
  isDeleting: boolean;
  isToggling: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 rounded-lg border bg-background px-4 py-3 ${
        isDragging ? 'opacity-70 shadow-md' : ''
      } ${!item.isActive ? 'opacity-60' : ''}`}
    >
      <button
        type="button"
        className="cursor-grab touch-none text-muted-foreground"
        aria-label={`Reorder announcement`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.message}</p>
        {item.linkUrl && (
          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
            <ExternalLink className="h-3 w-3 shrink-0" />
            {item.linkUrl}
            {item.openInNewTab && <span className="text-[10px]">(new tab)</span>}
          </p>
        )}
      </div>

      <Badge variant={item.isActive ? 'default' : 'secondary'} className="shrink-0 text-xs">
        {item.isActive ? 'Active' : 'Inactive'}
      </Badge>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onToggle(item.id, !item.isActive)}
          disabled={isToggling}
          className="h-7 px-2 text-xs"
        >
          {item.isActive ? 'Disable' : 'Enable'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => onEdit(item)}
          aria-label="Edit announcement"
        >
          <Pencil className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-destructive hover:text-destructive"
          onClick={() => onDelete(item.id)}
          disabled={isDeleting}
          aria-label="Delete announcement"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </li>
  );
}

function AnnouncementPreview({ items }: { items: AnnouncementRow[] }) {
  const active = items.filter((i) => i.isActive);
  if (active.length === 0) return null;

  const text = active.map((i) => i.message).join('  •  ');

  return (
    <div className="overflow-hidden rounded-md" style={{ background: '#102A43' }}>
      <div className="flex items-center justify-center py-2 px-4">
        <p className="truncate text-center text-xs font-medium" style={{ color: '#FFD600' }}>
          Preview:&nbsp;
          <span className="text-white">{text}</span>
        </p>
      </div>
    </div>
  );
}

export default function AnnouncementBarAdminPage() {
  const queryClient = useQueryClient();
  const [editingItem, setEditingItem] = useState<AnnouncementRow | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [items, setItems] = useState<AnnouncementRow[]>([]);
  const [reorderPending, setReorderPending] = useState(false);

  const { isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.homepage.announcementBar,
    queryFn: async () => {
      const res = await announcementBarApi.list();
      const data = (res.data ?? []) as AnnouncementRow[];
      setItems(data);
      return data;
    },
  });

  const { control, handleSubmit, reset, setValue } = useForm<FormValues>({
    defaultValues: { message: '', linkUrl: '', openInNewTab: false, isActive: true },
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.homepage.announcementBar });

  const createMutation = useMutation({
    // sortOrder is computed server-side (max + 1) so two admins adding at the
    // same time cannot both land on `items.length`.
    mutationFn: (data: FormValues) =>
      announcementBarApi.create({
        message: data.message,
        linkUrl: data.linkUrl || null,
        openInNewTab: data.openInNewTab,
        isActive: data.isActive,
      }),
    onSuccess: () => { invalidate(); resetForm(); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: FormValues }) =>
      announcementBarApi.update(id, {
        message: data.message,
        linkUrl: data.linkUrl || null,
        openInNewTab: data.openInNewTab,
        isActive: data.isActive,
      }),
    onSuccess: () => { invalidate(); resetForm(); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => announcementBarApi.delete(id),
    onSuccess: () => invalidate(),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      announcementBarApi.update(id, { isActive }),
    onSuccess: () => invalidate(),
  });

  const reorderMutation = useMutation({
    mutationFn: (ids: string[]) => announcementBarApi.reorder(ids),
    // Re-read the server order either way: on success it confirms the
    // persisted sequence, on failure (stale ids, network) it snaps the list
    // back instead of leaving an order the server never stored.
    onSettled: () => {
      setReorderPending(false);
      invalidate();
    },
  });

  function resetForm() {
    reset({ message: '', linkUrl: '', openInNewTab: false, isActive: true });
    setEditingItem(null);
    setShowForm(false);
  }

  function openEdit(item: AnnouncementRow) {
    setEditingItem(item);
    setValue('message', item.message);
    setValue('linkUrl', item.linkUrl ?? '');
    setValue('openInNewTab', item.openInNewTab);
    setValue('isActive', item.isActive);
    setShowForm(true);
  }

  function onSubmit(data: FormValues) {
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, data });
    } else {
      createMutation.mutate(data);
    }
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setItems((prev) => {
      const oldIndex = prev.findIndex((i) => i.id === active.id);
      const newIndex = prev.findIndex((i) => i.id === over.id);
      const next = arrayMove(prev, oldIndex, newIndex);
      setReorderPending(true);
      reorderMutation.mutate(next.map((i) => i.id));
      return next;
    });
  }

  const isPending = createMutation.isPending || updateMutation.isPending;

  if (isError) {
    return (
      <>
        <Button variant="ghost" asChild className="mb-4">
          <Link href="/homepage"><ArrowLeft className="mr-2 h-4 w-4" />Back to Homepage</Link>
        </Button>
        <PageHeader title="Announcement Bar" description="Manage scrolling announcements" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/homepage">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Homepage
        </Link>
      </Button>
      <PageHeader
        title="Announcement Bar"
        description="Manage the scrolling announcement strip shown above the header on all pages."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* List */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-lg">Announcements</CardTitle>
            <Button
              size="sm"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            <AnnouncementPreview items={items} />

            {isLoading ? (
              <div className="h-32 animate-pulse rounded-lg bg-muted" />
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-10 text-center">
                <Megaphone className="h-8 w-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">No announcements yet.</p>
                <Button size="sm" onClick={() => setShowForm(true)}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add first announcement
                </Button>
              </div>
            ) : (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                  <ul className="space-y-2">
                    {items.map((item) => (
                      <SortableRow
                        key={item.id}
                        item={item}
                        onEdit={openEdit}
                        onDelete={(id) => deleteMutation.mutate(id)}
                        onToggle={(id, isActive) => toggleMutation.mutate({ id, isActive })}
                        isDeleting={deleteMutation.isPending && deleteMutation.variables === item.id}
                        isToggling={toggleMutation.isPending && toggleMutation.variables?.id === item.id}
                      />
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
            )}

            {reorderPending && (
              <p className="text-xs text-muted-foreground">Saving order…</p>
            )}
            {(reorderMutation.isError || deleteMutation.isError || toggleMutation.isError) && (
              <p className="text-xs text-destructive" role="alert">
                {getQueryErrorMessage(reorderMutation.error ?? deleteMutation.error ?? toggleMutation.error) ||
                  'Could not update announcements. Please try again.'}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Form */}
        {showForm && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-lg">
                {editingItem ? 'Edit Announcement' : 'New Announcement'}
              </CardTitle>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={resetForm}>
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <FormInput
                  control={control}
                  name="message"
                  label="Message"
                  placeholder="🎁 Free Shipping on Eligible Orders"
                  required
                />
                <FormInput
                  control={control}
                  name="linkUrl"
                  label="Link URL (optional)"
                  placeholder="https://khilonajunction.com/offers"
                />
                <FormCheckbox control={control} name="openInNewTab" label="Open link in new tab" />
                <FormCheckbox control={control} name="isActive" label="Active (show on storefront)" />

                <div className="flex gap-2 pt-1">
                  <Button type="submit" disabled={isPending}>
                    {isPending ? 'Saving…' : editingItem ? 'Save changes' : 'Add announcement'}
                  </Button>
                  <Button type="button" variant="outline" onClick={resetForm}>
                    Cancel
                  </Button>
                </div>

                {(createMutation.isError || updateMutation.isError) && (
                  <p className="text-sm text-destructive" role="alert">
                    {getQueryErrorMessage(createMutation.error ?? updateMutation.error) ||
                      'Could not save. Please try again.'}
                  </p>
                )}
              </form>
            </CardContent>
          </Card>
        )}
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        Drag rows to reorder. Changes take effect immediately on the storefront.
      </p>
    </>
  );
}
