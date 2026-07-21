'use client';

import { useEffect, useState } from 'react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GripVertical, Plus, Trash2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { cmsExperienceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface MenuRow {
  id: string;
  name: string;
  slug: string;
  location: string;
  isActive: boolean;
}

interface MenuItem {
  id?: string;
  label: string;
  url: string;
  openInNewTab: boolean;
  isActive: boolean;
  sortOrder: number;
}

function SortableItem({
  item,
  index,
  onChange,
  onRemove,
}: {
  item: MenuItem;
  index: number;
  onChange: (index: number, patch: Partial<MenuItem>) => void;
  onRemove: (index: number) => void;
}) {
  const id = item.id ?? `new-${index}`;
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <li ref={setNodeRef} style={style} className="flex items-start gap-2 rounded-md border p-2">
      <button type="button" className="mt-2 cursor-grab text-muted-foreground" {...attributes} {...listeners}>
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="grid flex-1 gap-2 sm:grid-cols-2">
        <Input
          placeholder="Label"
          value={item.label}
          onChange={(e) => onChange(index, { label: e.target.value })}
        />
        <Input
          placeholder="URL"
          value={item.url}
          onChange={(e) => onChange(index, { url: e.target.value })}
        />
        <label className="flex items-center gap-2 text-xs sm:col-span-2">
          <input
            type="checkbox"
            checked={item.openInNewTab}
            onChange={(e) => onChange(index, { openInNewTab: e.target.checked })}
          />
          Open in new tab
        </label>
      </div>
      <Button type="button" variant="ghost" size="sm" onClick={() => onRemove(index)}>
        <Trash2 className="h-4 w-4" />
      </Button>
    </li>
  );
}

export default function CmsMenusPage() {
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [newMenu, setNewMenu] = useState({ name: '', slug: '', location: 'header' });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const { data: menus = [], isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cms.menus.all,
    queryFn: async () => {
      const res = await cmsExperienceApi.listMenus();
      return (res.data ?? []) as MenuRow[];
    },
  });

  const { data: menuDetail } = useQuery({
    queryKey: queryKeys.cms.menus.detail(selectedId ?? ''),
    queryFn: async () => {
      const res = await cmsExperienceApi.getMenu(selectedId!);
      return res.data as MenuRow & { items: Array<Record<string, unknown>> };
    },
    enabled: !!selectedId,
  });

  useEffect(() => {
    if (!menuDetail) return;
    setItems(
      (menuDetail.items ?? []).map((i, idx) => ({
        id: String(i.id),
        label: String(i.label ?? ''),
        url: String(i.url ?? ''),
        openInNewTab: Boolean(i.openInNewTab),
        isActive: i.isActive !== false,
        sortOrder: Number(i.sortOrder ?? idx),
      })),
    );
  }, [menuDetail]);

  useEffect(() => {
    if (!selectedId && menus[0]) setSelectedId(menus[0].id);
  }, [menus, selectedId]);

  const createMutation = useMutation({
    mutationFn: () =>
      cmsExperienceApi.createMenu({
        name: newMenu.name,
        slug: newMenu.slug || newMenu.name.toLowerCase().replace(/\s+/g, '-'),
        location: newMenu.location,
      }),
    onSuccess: (res) => {
      setNewMenu({ name: '', slug: '', location: 'header' });
      void qc.invalidateQueries({ queryKey: queryKeys.cms.menus.all });
      const created = res.data as { id?: string } | null;
      if (created?.id) setSelectedId(created.id);
    },
  });

  const saveItemsMutation = useMutation({
    mutationFn: () =>
      cmsExperienceApi.replaceMenuItems(
        selectedId!,
        items.map((item, i) => ({
          label: item.label,
          url: item.url || null,
          openInNewTab: item.openInNewTab,
          isActive: item.isActive,
          sortOrder: i,
        })),
      ),
    onSuccess: () => {
      if (selectedId) void qc.invalidateQueries({ queryKey: queryKeys.cms.menus.detail(selectedId) });
    },
  });

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setItems((prev) => {
      const ids = prev.map((it, i) => it.id ?? `new-${i}`);
      const oldIndex = ids.indexOf(String(active.id));
      const newIndex = ids.indexOf(String(over.id));
      return arrayMove(prev, oldIndex, newIndex);
    });
  }

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader title="Menus" description="Header, footer, and mega-menu navigation builder" />

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-sm">Menus</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
            {menus.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedId(m.id)}
                className={`w-full rounded-md border px-3 py-2 text-left text-sm ${
                  selectedId === m.id ? 'border-primary bg-muted' : ''
                }`}
              >
                <span className="font-medium">{m.name}</span>
                <span className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="outline">{m.location}</Badge>
                  {m.slug}
                </span>
              </button>
            ))}

            <div className="space-y-2 border-t pt-3">
              <Label>New menu</Label>
              <Input
                placeholder="Name"
                value={newMenu.name}
                onChange={(e) => setNewMenu((n) => ({ ...n, name: e.target.value }))}
              />
              <Input
                placeholder="Location (header/footer/mega)"
                value={newMenu.location}
                onChange={(e) => setNewMenu((n) => ({ ...n, location: e.target.value }))}
              />
              <Button
                size="sm"
                className="w-full"
                disabled={!newMenu.name || createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                Create menu
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">
              {menuDetail?.name ?? 'Select a menu'} — items
            </CardTitle>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedId}
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    { label: 'New link', url: '/', openInNewTab: false, isActive: true, sortOrder: prev.length },
                  ])
                }
              >
                <Plus className="mr-1 h-4 w-4" />
                Add item
              </Button>
              <Button
                size="sm"
                disabled={!selectedId || saveItemsMutation.isPending}
                onClick={() => saveItemsMutation.mutate()}
              >
                {saveItemsMutation.isPending ? 'Saving…' : 'Save items'}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {!selectedId ? (
              <p className="text-sm text-muted-foreground">Choose or create a menu.</p>
            ) : (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext
                  items={items.map((it, i) => it.id ?? `new-${i}`)}
                  strategy={verticalListSortingStrategy}
                >
                  <ul className="space-y-2">
                    {items.map((item, index) => (
                      <SortableItem
                        key={item.id ?? `new-${index}`}
                        item={item}
                        index={index}
                        onChange={(i, patch) =>
                          setItems((prev) => prev.map((row, idx) => (idx === i ? { ...row, ...patch } : row)))
                        }
                        onRemove={(i) => setItems((prev) => prev.filter((_, idx) => idx !== i))}
                      />
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
            )}
            {selectedId && items.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">No items yet</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
