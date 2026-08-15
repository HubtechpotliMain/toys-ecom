'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Copy, Eye, EyeOff, GripVertical, ChevronUp, ChevronDown } from 'lucide-react';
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
import type { ContentSectionDto } from '@repo/types';
import { SECTION_TYPE_LABELS, PLACEMENT_LABELS } from '@repo/types';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { contentSectionsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { getQueryErrorMessage } from '@/lib/api-client';

const PLACEMENT_OPTIONS = [
  { value: '', label: 'All Pages' },
  { value: 'homepage', label: 'Homepage' },
  { value: 'category_page', label: 'Category Page' },
  { value: 'collection_page', label: 'Collection Page' },
  { value: 'brand_page', label: 'Brand Page' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'disabled', label: 'Disabled' },
];

function SortableSectionRow({
  section,
  canReorder,
  isFirst,
  isLast,
  onMove,
  onPublishToggle,
  onDuplicate,
  onDelete,
  publishPending,
  duplicatePending,
  deletePending,
}: {
  section: ContentSectionDto;
  canReorder: boolean;
  isFirst: boolean;
  isLast: boolean;
  onMove: (id: string, direction: -1 | 1) => void;
  onPublishToggle: (section: ContentSectionDto) => void;
  onDuplicate: (id: string) => void;
  onDelete: (section: ContentSectionDto) => void;
  publishPending: boolean;
  duplicatePending: boolean;
  deletePending: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
    disabled: !canReorder,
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
          className="cursor-grab touch-none text-muted-foreground/40 disabled:cursor-not-allowed disabled:opacity-30"
          aria-label={`Drag to reorder ${section.name}`}
          disabled={!canReorder}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <div className="flex flex-col">
          <button
            type="button"
            className="text-muted-foreground/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-20"
            aria-label={`Move ${section.name} up`}
            disabled={!canReorder || isFirst}
            onClick={() => onMove(section.id, -1)}
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className="text-muted-foreground/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-20"
            aria-label={`Move ${section.name} down`}
            disabled={!canReorder || isLast}
            onClick={() => onMove(section.id, 1)}
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium">{section.name}</span>
          <StatusBadge status={section.status} />
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
          <span>{SECTION_TYPE_LABELS[section.type as keyof typeof SECTION_TYPE_LABELS] ?? section.type}</span>
          <span>·</span>
          <span>{PLACEMENT_LABELS[section.placement as keyof typeof PLACEMENT_LABELS] ?? section.placement}</span>
          <span>·</span>
          <span>{section.itemCount ?? section.items.length} items</span>
          {section.startAt && (
            <>
              <span>·</span>
              <span>Starts {new Date(section.startAt).toLocaleDateString()}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {section.status === 'published' ? (
          <Button variant="ghost" size="icon" title="Unpublish" onClick={() => onPublishToggle(section)} disabled={publishPending}>
            <EyeOff className="h-4 w-4" />
          </Button>
        ) : (
          <Button variant="ghost" size="icon" title="Publish" onClick={() => onPublishToggle(section)} disabled={publishPending}>
            <Eye className="h-4 w-4" />
          </Button>
        )}
        <Button variant="ghost" size="icon" title="Duplicate" onClick={() => onDuplicate(section.id)} disabled={duplicatePending}>
          <Copy className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" asChild title="Edit">
          <Link href={`/content/sections/${section.id}/edit`}>
            <Pencil className="h-4 w-4" />
          </Link>
        </Button>
        <Button
          variant="ghost" size="icon"
          title="Delete"
          className="text-destructive hover:text-destructive"
          onClick={() => onDelete(section)}
          disabled={deletePending}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export default function ContentSectionsPage() {
  const queryClient = getQueryClient();
  const [search, setSearch] = useState('');
  const [placement, setPlacement] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [orderedSections, setOrderedSections] = useState<ContentSectionDto[]>([]);

  const params = { q: search || undefined, placement: placement || undefined, status: status || undefined };
  const filtersActive = Boolean(search || placement || status);
  const canReorder = !filtersActive;

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.content.sections.list(params),
    queryFn: async () => {
      const res = await contentSectionsApi.list(params);
      return (res.data ?? []) as ContentSectionDto[];
    },
  });

  useEffect(() => {
    setOrderedSections(data ?? []);
  }, [data]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: queryKeys.content.sections.all });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => contentSectionsApi.delete(id),
    onSuccess: invalidate,
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const publishMutation = useMutation({
    mutationFn: (id: string) => contentSectionsApi.publish(id),
    onSuccess: invalidate,
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const unpublishMutation = useMutation({
    mutationFn: (id: string) => contentSectionsApi.unpublish(id),
    onSuccess: invalidate,
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => contentSectionsApi.duplicate(id),
    onSuccess: invalidate,
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const reorderMutation = useMutation({
    mutationFn: (ids: string[]) => contentSectionsApi.reorder(ids),
    onError: (err) => {
      setError(getQueryErrorMessage(err));
      setOrderedSections(data ?? []);
    },
    onSuccess: invalidate,
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function commitOrder(next: ContentSectionDto[]) {
    setOrderedSections(next);
    reorderMutation.mutate(next.map((s) => s.id));
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = orderedSections.findIndex((s) => s.id === active.id);
    const newIndex = orderedSections.findIndex((s) => s.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    commitOrder(arrayMove(orderedSections, oldIndex, newIndex));
  }

  function onMove(id: string, direction: -1 | 1) {
    const index = orderedSections.findIndex((s) => s.id === id);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= orderedSections.length) return;
    commitOrder(arrayMove(orderedSections, index, targetIndex));
  }

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title="Merchandising Sections"
        description="Create and manage homepage and storefront content sections"
        actions={
          <Button asChild>
            <Link href="/content/sections/new"><Plus className="mr-2 h-4 w-4" />New Section</Link>
          </Button>
        }
      />

      {error && (
        <div className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
      )}

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search sections…" className="w-64" />
        <select
          value={placement}
          onChange={(e) => setPlacement(e.target.value)}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          {PLACEMENT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {filtersActive && orderedSections.length > 0 && (
        <p className="mb-3 text-xs text-muted-foreground">
          Clear filters to reorder sections — reordering acts on the full list.
        </p>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : orderedSections.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-16 text-center">
          <p className="text-lg font-semibold">No sections yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Create your first merchandising section to get started.</p>
          <Button asChild className="mt-4">
            <Link href="/content/sections/new">Create Section</Link>
          </Button>
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={orderedSections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            <div className="divide-y rounded-xl border bg-card">
              {orderedSections.map((section, index) => (
                <SortableSectionRow
                  key={section.id}
                  section={section}
                  canReorder={canReorder}
                  isFirst={index === 0}
                  isLast={index === orderedSections.length - 1}
                  onMove={onMove}
                  onPublishToggle={(s) =>
                    s.status === 'published'
                      ? unpublishMutation.mutate(s.id)
                      : publishMutation.mutate(s.id)
                  }
                  onDuplicate={(id) => duplicateMutation.mutate(id)}
                  onDelete={(s) => {
                    if (confirm(`Delete "${s.name}"?`)) deleteMutation.mutate(s.id);
                  }}
                  publishPending={publishMutation.isPending || unpublishMutation.isPending}
                  duplicatePending={duplicateMutation.isPending}
                  deletePending={deleteMutation.isPending}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </>
  );
}
