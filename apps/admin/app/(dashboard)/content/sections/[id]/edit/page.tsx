'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Image from 'next/image';
import {
  SECTION_TYPES, SECTION_TYPE_LABELS, SECTION_PLACEMENTS, PLACEMENT_LABELS,
  DESTINATION_TYPES,
  type ContentSectionDto, type ContentSectionItemDto,
} from '@repo/types';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { contentSectionsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryErrorMessage } from '@/lib/api-client';
import { Pencil, Trash2, Plus, GripVertical, Eye, EyeOff } from 'lucide-react';

const DEST_LABELS: Record<string, string> = {
  category: 'Category',
  subcategory: 'Subcategory',
  collection: 'Collection',
  brand: 'Brand',
  age_group: 'Age Group',
  product: 'Product',
  search: 'Search',
  campaign: 'Campaign',
  internal_url: 'Internal URL',
  external_url: 'External URL',
};

function ItemForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: Partial<ContentSectionItemDto>;
  onSave: (data: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({
    title: initial?.title ?? '',
    subtitle: initial?.subtitle ?? '',
    badge: initial?.badge ?? '',
    imageUrl: initial?.imageUrl ?? '',
    mobileImageUrl: initial?.mobileImageUrl ?? '',
    destinationType: initial?.destinationType ?? '',
    destinationId: initial?.destinationId ?? '',
    customUrl: initial?.customUrl ?? '',
    openInNewTab: initial?.openInNewTab ?? false,
    isActive: initial?.isActive ?? true,
  });

  return (
    <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Title</Label>
          <Input
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Card label"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Subtitle</Label>
          <Input
            value={form.subtitle}
            onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
            placeholder="Optional subtitle"
          />
        </div>
      </div>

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

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Destination Type</Label>
          <select
            value={form.destinationType}
            onChange={(e) => setForm((f) => ({ ...f, destinationType: e.target.value }))}
            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
          >
            <option value="">None</option>
            {DESTINATION_TYPES.map((t) => (
              <option key={t} value={t}>{DEST_LABELS[t] ?? t}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">
            {['internal_url', 'external_url', 'search'].includes(form.destinationType)
              ? 'URL / Query'
              : 'Destination ID (UUID)'}
          </Label>
          <Input
            value={form.customUrl || form.destinationId}
            onChange={(e) => {
              if (['internal_url', 'external_url', 'search'].includes(form.destinationType)) {
                setForm((f) => ({ ...f, customUrl: e.target.value, destinationId: '' }));
              } else {
                setForm((f) => ({ ...f, destinationId: e.target.value, customUrl: '' }));
              }
            }}
            placeholder={
              ['internal_url', 'external_url', 'search'].includes(form.destinationType)
                ? '/path or https://…'
                : 'UUID of target entity'
            }
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label className="text-xs">Badge</Label>
        <Input
          value={form.badge}
          onChange={(e) => setForm((f) => ({ ...f, badge: e.target.value }))}
          placeholder="e.g. New, Sale"
        />
      </div>

      <div className="flex items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.openInNewTab}
            onChange={(e) => setForm((f) => ({ ...f, openInNewTab: e.target.checked }))}
          />
          Open in new tab
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
          />
          Active
        </label>
      </div>

      <div className="flex gap-2 pt-1">
        <Button size="sm" onClick={() => onSave(form as Record<string, unknown>)}>Save Item</Button>
        <Button size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

export default function EditSectionPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [error, setError] = useState<string | null>(null);
  const [addingItem, setAddingItem] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  const { data: section, isLoading } = useQuery({
    queryKey: queryKeys.content.sections.detail(id),
    queryFn: async () => {
      const res = await contentSectionsApi.get(id);
      return res.data as ContentSectionDto;
    },
  });

  const [form, setForm] = useState({
    name: '',
    type: 'IMAGE_CARD_CAROUSEL',
    title: '',
    subtitle: '',
    placement: 'homepage',
    status: 'draft',
    startAt: '',
    endAt: '',
  });

  useEffect(() => {
    if (section) {
      setForm({
        name: section.name,
        type: section.type,
        title: section.title ?? '',
        subtitle: section.subtitle ?? '',
        placement: section.placement,
        status: section.status,
        startAt: section.startAt ? section.startAt.slice(0, 16) : '',
        endAt: section.endAt ? section.endAt.slice(0, 16) : '',
      });
    }
  }, [section]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.content.sections.detail(id) });
    queryClient.invalidateQueries({ queryKey: queryKeys.content.sections.all });
  };

  const updateMutation = useMutation({
    mutationFn: (data: unknown) => contentSectionsApi.update(id, data),
    onSuccess: invalidate,
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const publishMutation = useMutation({
    mutationFn: () => contentSectionsApi.publish(id),
    onSuccess: invalidate,
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const unpublishMutation = useMutation({
    mutationFn: () => contentSectionsApi.unpublish(id),
    onSuccess: invalidate,
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const addItemMutation = useMutation({
    mutationFn: (data: unknown) => contentSectionsApi.addItem(id, data),
    onSuccess: () => { invalidate(); setAddingItem(false); },
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const updateItemMutation = useMutation({
    mutationFn: ({ itemId, data }: { itemId: string; data: unknown }) =>
      contentSectionsApi.updateItem(id, itemId, data),
    onSuccess: () => { invalidate(); setEditingItemId(null); },
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const deleteItemMutation = useMutation({
    mutationFn: (itemId: string) => contentSectionsApi.deleteItem(id, itemId),
    onSuccess: invalidate,
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    updateMutation.mutate({
      name: form.name,
      type: form.type,
      title: form.title || null,
      subtitle: form.subtitle || null,
      placement: form.placement,
      status: form.status,
      startAt: form.startAt ? new Date(form.startAt).toISOString() : null,
      endAt: form.endAt ? new Date(form.endAt).toISOString() : null,
    });
  };

  if (isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!section) return <div className="p-8">Section not found.</div>;

  return (
    <>
      <PageHeader
        title={`Edit: ${section.name}`}
        description={`${SECTION_TYPE_LABELS[section.type as keyof typeof SECTION_TYPE_LABELS] ?? section.type} · ${PLACEMENT_LABELS[section.placement as keyof typeof PLACEMENT_LABELS] ?? section.placement}`}
        actions={
          <div className="flex gap-2">
            {section.status === 'published' ? (
              <Button variant="outline" onClick={() => unpublishMutation.mutate()} disabled={unpublishMutation.isPending}>
                <EyeOff className="mr-2 h-4 w-4" />Unpublish
              </Button>
            ) : (
              <Button onClick={() => publishMutation.mutate()} disabled={publishMutation.isPending}>
                <Eye className="mr-2 h-4 w-4" />Publish
              </Button>
            )}
            <Button variant="outline" onClick={() => router.push('/content/sections')}>
              ← All Sections
            </Button>
          </div>
        }
      />

      {error && (
        <div className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Section settings */}
        <div className="lg:col-span-1">
          <form onSubmit={handleSave} className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Section Settings</h2>

            <div className="space-y-1.5">
              <Label htmlFor="name" className="text-xs">Name</Label>
              <Input id="name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="type" className="text-xs">Type</Label>
              <select id="type" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                {SECTION_TYPES.map((t) => <option key={t} value={t}>{SECTION_TYPE_LABELS[t]}</option>)}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="title" className="text-xs">Display Title</Label>
              <Input id="title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Visible heading" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="subtitle" className="text-xs">Subtitle</Label>
              <Input id="subtitle" value={form.subtitle} onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))} placeholder="e.g. Starting @ ₹399" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="placement" className="text-xs">Placement</Label>
              <select id="placement" value={form.placement} onChange={(e) => setForm((f) => ({ ...f, placement: e.target.value }))}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                {SECTION_PLACEMENTS.map((p) => <option key={p} value={p}>{PLACEMENT_LABELS[p]}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Start (UTC)</Label>
                <Input type="datetime-local" value={form.startAt} onChange={(e) => setForm((f) => ({ ...f, startAt: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">End (UTC)</Label>
                <Input type="datetime-local" value={form.endAt} onChange={(e) => setForm((f) => ({ ...f, endAt: e.target.value }))} />
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? 'Saving…' : 'Save Changes'}
            </Button>
          </form>
        </div>

        {/* Items */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Section Items ({section.items.length})</h2>
            <Button size="sm" onClick={() => setAddingItem(true)} disabled={addingItem}>
              <Plus className="mr-1 h-3.5 w-3.5" />Add Item
            </Button>
          </div>

          {addingItem && (
            <ItemForm
              onSave={(data) => addItemMutation.mutate(data)}
              onCancel={() => setAddingItem(false)}
            />
          )}

          <div className="space-y-2">
            {section.items.map((item) => (
              <div key={item.id}>
                {editingItemId === item.id ? (
                  <ItemForm
                    initial={item}
                    onSave={(data) => updateItemMutation.mutate({ itemId: item.id, data })}
                    onCancel={() => setEditingItemId(null)}
                  />
                ) : (
                  <div className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3">
                    <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground/40 cursor-grab" />
                    {item.imageUrl && (
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-muted">
                        <Image src={item.imageUrl} alt={item.title ?? ''} fill className="object-cover" sizes="48px" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-sm font-medium">{item.title ?? '(Untitled)'}</p>
                      {item.destinationType && (
                        <p className="text-xs text-muted-foreground">
                          {DEST_LABELS[item.destinationType] ?? item.destinationType}
                          {item.resolvedUrl && <> → <span className="font-mono">{item.resolvedUrl}</span></>}
                        </p>
                      )}
                    </div>
                    {!item.isActive && <Badge variant="secondary">Inactive</Badge>}
                    <div className="flex gap-1 shrink-0">
                      <Button variant="ghost" size="icon" onClick={() => setEditingItemId(item.id)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost" size="icon"
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          if (confirm('Delete this item?')) deleteItemMutation.mutate(item.id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {section.items.length === 0 && !addingItem && (
              <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                No items yet. Click &quot;Add Item&quot; to add images and destinations.
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
