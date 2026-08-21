'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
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
import { ArrowLeft, GripVertical, Plus, X } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { categoriesApi, homepageApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';

const MAX_CATEGORIES = 10;

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
}

function SortableCategory({ category, onRemove }: { category: CategoryRow; onRemove: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: category.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-3 rounded-md border bg-background px-3 py-2 ${isDragging ? 'opacity-70 shadow-soft' : ''}`}
    >
      <button type="button" className="cursor-grab touch-none text-muted-foreground" aria-label={`Reorder ${category.name}`} {...attributes} {...listeners}>
        <GripVertical className="h-4 w-4" />
      </button>
      <span className="w-6 text-sm text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{category.name}</span>
      <button type="button" onClick={() => onRemove(category.id)} className="text-muted-foreground hover:text-destructive" aria-label={`Remove ${category.name}`}>
        <X className="h-4 w-4" />
      </button>
    </li>
  );
}

export default function HeaderCategoryNavigationPage() {
  const queryClient = getQueryClient();
  const [enabled, setEnabled] = useState(false);
  const [selected, setSelected] = useState<CategoryRow[]>([]);
  const [search, setSearch] = useState('');
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const configQuery = useQuery({
    queryKey: queryKeys.homepage.headerCategoryNavigation,
    queryFn: async () => (await homepageApi.getHeaderCategoryNavigation()).data as { config: { enabled: boolean }; categories: CategoryRow[] },
  });
  const optionsQuery = useQuery({
    queryKey: [...queryKeys.categories.list({ q: search, limit: 25 }), 'header-navigation'],
    queryFn: async () => (await categoriesApi.options({ q: search || undefined, limit: 25 })).data,
  });

  useEffect(() => {
    if (!configQuery.data) return;
    setEnabled(configQuery.data.config.enabled);
    setSelected(configQuery.data.categories);
  }, [configQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () => homepageApi.updateHeaderCategoryNavigation({
      config: { enabled },
      categoryIds: selected.map((category) => category.id),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.homepage.headerCategoryNavigation });
    },
  });

  const addCategory = (category: CategoryRow) => {
    if (selected.length >= MAX_CATEGORIES || selected.some((item) => item.id === category.id)) return;
    setSelected((current) => [...current, category]);
  };

  const onDragEnd = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return;
    setSelected((current) => {
      const oldIndex = current.findIndex((item) => item.id === event.active.id);
      const newIndex = current.findIndex((item) => item.id === event.over?.id);
      return oldIndex < 0 || newIndex < 0 ? current : arrayMove(current, oldIndex, newIndex);
    });
  };

  if (configQuery.isError) {
    return <ErrorState error={configQuery.error} onRetry={() => configQuery.refetch()} />;
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/homepage"><ArrowLeft className="mr-2 h-4 w-4" />Homepage</Link>
      </Button>
      <PageHeader
        title="Header Category Navigation"
        description="Configure the featured categories in the yellow navigation below the header."
        actions={<Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || (enabled && selected.length !== MAX_CATEGORIES)}>{saveMutation.isPending ? 'Saving...' : 'Save changes'}</Button>}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Selected Categories: {selected.length} / {MAX_CATEGORIES}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} className="h-4 w-4 rounded border-input" />
              Enable header category navigation
            </label>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={selected.map((category) => category.id)} strategy={verticalListSortingStrategy}>
                <ol className="space-y-2">
                  {selected.map((category, index) => (
                    <div key={category.id} className="contents"><SortableCategory category={category} onRemove={(id) => setSelected((current) => current.filter((item) => item.id !== id))} /><span className="sr-only">Position {index + 1}</span></div>
                  ))}
                </ol>
              </SortableContext>
            </DndContext>
            {enabled && selected.length !== MAX_CATEGORIES ? <p className="text-sm text-destructive">Please select 10 categories for the header navigation.</p> : null}
            {selected.length === MAX_CATEGORIES ? <p className="text-sm text-muted-foreground">Maximum 10 categories allowed.</p> : null}
            {saveMutation.isSuccess ? <p className="text-sm text-success">Saved successfully.</p> : null}
            {saveMutation.isError ? <p className="text-sm text-destructive">Could not save. Try again.</p> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Add a Category</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search categories..." className="h-10 w-full rounded-md border bg-background px-3 text-sm" />
            <ul className="max-h-[32rem] space-y-2 overflow-y-auto">
              {(optionsQuery.data ?? []).filter((category) => !selected.some((item) => item.id === category.id)).map((category) => (
                <li key={category.id} className="flex items-center gap-3 rounded-md border px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{category.name}</span>
                  <Button type="button" size="sm" variant="outline" onClick={() => addCategory(category)} disabled={selected.length >= MAX_CATEGORIES}><Plus className="mr-1 h-4 w-4" />Add</Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}