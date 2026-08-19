'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { Pencil, Trash2, Plus, GripVertical, Eye, EyeOff, ChevronDown, ChevronUp } from 'lucide-react';
import { MediaPickerField } from '@/components/cms/media-picker';
import { ImageGuide } from '@/components/cms/ImageGuide';
import { getSectionSpec } from '@/lib/section-image-specs';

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

// ---------------------------------------------------------------------------
// ItemForm — enhanced with MediaPickerField + ImageGuide
// ---------------------------------------------------------------------------

function ItemForm({
  initial,
  sectionId,
  sectionType,
  sectionName,
  sectionTitle,
  onSave,
  onCancel,
  errors,
}: {
  initial?: Partial<ContentSectionItemDto>;
  sectionId: string;
  sectionType: string;
  sectionName?: string;
  sectionTitle?: string;
  onSave: (data: Record<string, unknown>) => void;
  onCancel: () => void;
  errors?: { field: string; message: string }[];
}) {
  const [form, setForm] = useState({
    title: initial?.title ?? '',
    subtitle: initial?.subtitle ?? '',
    badge: initial?.badge ?? '',
    imageUrl: initial?.imageUrl ?? '',
    mobileImageUrl: initial?.mobileImageUrl ?? '',
    imageAssetId: initial?.imageAssetId ?? '',
    mobileImageAssetId: initial?.mobileImageAssetId ?? '',
    destinationType: initial?.destinationType ?? '',
    destinationId: initial?.destinationId ?? '',
    customUrl: initial?.customUrl ?? '',
    openInNewTab: initial?.openInNewTab ?? false,
    isActive: initial?.isActive ?? true,
  });

  const [showGuide, setShowGuide] = useState(false);
  const spec = getSectionSpec(sectionType);
  const needsImage = spec && spec.imageRequired !== 'not_required';
  const isUrlDest = ['internal_url', 'external_url', 'search'].includes(form.destinationType);

  const getFieldError = (field: string) => errors?.find(e => e.field === field)?.message;

  return (
    <div className="space-y-4 rounded-lg border bg-muted/20 p-4">
      {errors && errors.length > 0 && (
        <div className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          <p className="font-semibold mb-1">⚠ Please fix the following:</p>
          <ul className="list-disc pl-5 space-y-1">
            {errors.map((e, idx) => (
              <li key={idx}>
                <span className="font-medium capitalize">{e.field}</span>: {e.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Image Guide collapsible (only for types that use images) ── */}
      {needsImage && (
        <div>
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="flex w-full items-center justify-between rounded-md border bg-background px-3 py-2 text-sm font-medium hover:bg-muted/50"
          >
            <span className="flex items-center gap-2">
              <span>{spec?.icon}</span>
              <span>Image guide for {spec?.label}</span>
              {spec?.imageRequired === 'required' && (
                <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] text-orange-700">Required</span>
              )}
              {spec?.imageRequired === 'optional' && (
                <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] text-blue-700">Optional</span>
              )}
            </span>
            {showGuide ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            )}
          </button>
          {showGuide && (
            <div className="mt-2">
              <ImageGuide
                sectionType={sectionType}
                sectionName={sectionName}
                sectionTitle={sectionTitle}
                compact
              />
            </div>
          )}
        </div>
      )}

      {/* ── Title / Subtitle ── */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Title</Label>
          <Input
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Card label"
            className={getFieldError('title') ? 'border-destructive' : ''}
          />
          {getFieldError('title') && <p className="text-[10px] text-destructive">{getFieldError('title')}</p>}
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Subtitle</Label>
          <Input
            value={form.subtitle}
            onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
            placeholder="Optional subtitle"
            className={getFieldError('subtitle') ? 'border-destructive' : ''}
          />
          {getFieldError('subtitle') && <p className="text-[10px] text-destructive">{getFieldError('subtitle')}</p>}
        </div>
      </div>

      {/* ── Desktop Image ── */}
      {needsImage ? (
        <div className="space-y-1">
          <MediaPickerField
            label={`Desktop Image${spec?.imageRequired === 'required' ? ' *' : ''}`}
            value={form.imageUrl}
            helpText={spec?.desktop ? `Browse or upload. Recommended: ${spec.desktop.width}×${spec.desktop.height} px (${spec.desktop.aspectLabel}). Max ${spec.desktop.maxFileSizeMB}MB.` : undefined}
            onChange={(url, asset) =>
              setForm((f) => ({
                ...f,
                imageUrl: url,
                imageAssetId: asset?.id ?? f.imageAssetId,
              }))
            }
            usage={{ entityType: 'content_section_item', entityId: sectionId, field: 'imageUrl' }}
          />
          {getFieldError('imageUrl') && <p className="text-[10px] text-destructive">{getFieldError('imageUrl')}</p>}
          {getFieldError('imageAssetId') && <p className="text-[10px] text-destructive">{getFieldError('imageAssetId')}</p>}
        </div>
      ) : (
        <div className="space-y-1">
          <Label className="text-xs">Image URL (Desktop)</Label>
          <Input
            value={form.imageUrl}
            onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
            placeholder="https://…"
            className={getFieldError('imageUrl') ? 'border-destructive' : ''}
          />
          {getFieldError('imageUrl') && <p className="text-[10px] text-destructive">{getFieldError('imageUrl')}</p>}
        </div>
      )}

      {/* ── Mobile Image ── */}
      {needsImage && spec?.mobile ? (
        <div className="space-y-1">
          <MediaPickerField
            label="Mobile Image (optional)"
            value={form.mobileImageUrl}
            helpText={`Browse or upload. Recommended: ${spec.mobile.width}×${spec.mobile.height} px (${spec.mobile.aspectLabel}). Max ${spec.mobile.maxFileSizeMB}MB.`}
            onChange={(url, asset) =>
              setForm((f) => ({
                ...f,
                mobileImageUrl: url,
                mobileImageAssetId: asset?.id ?? f.mobileImageAssetId,
              }))
            }
            usage={{ entityType: 'content_section_item', entityId: sectionId, field: 'mobileImageUrl' }}
          />
          {getFieldError('mobileImageUrl') && <p className="text-[10px] text-destructive">{getFieldError('mobileImageUrl')}</p>}
        </div>
      ) : (
        <div className="space-y-1">
          <Label className="text-xs">Mobile Image URL</Label>
          <Input
            value={form.mobileImageUrl}
            onChange={(e) => setForm((f) => ({ ...f, mobileImageUrl: e.target.value }))}
            placeholder="https://… (optional, falls back to desktop image)"
            className={getFieldError('mobileImageUrl') ? 'border-destructive' : ''}
          />
          {getFieldError('mobileImageUrl') && <p className="text-[10px] text-destructive">{getFieldError('mobileImageUrl')}</p>}
        </div>
      )}

      {/* ── Destination ── */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Destination Type</Label>
          <select
            value={form.destinationType}
            onChange={(e) => setForm((f) => ({ ...f, destinationType: e.target.value, customUrl: '', destinationId: '' }))}
            className={`w-full rounded-md border bg-background px-3 py-1.5 text-sm ${getFieldError('destinationType') ? 'border-destructive' : 'border-input'}`}
          >
            <option value="">None</option>
            {DESTINATION_TYPES.map((t) => (
              <option key={t} value={t}>{DEST_LABELS[t] ?? t}</option>
            ))}
          </select>
          {getFieldError('destinationType') && <p className="text-[10px] text-destructive">{getFieldError('destinationType')}</p>}
        </div>
        
        {form.destinationType && form.destinationType !== 'none' && (
          <div className="space-y-1">
            <Label className="text-xs">
              {isUrlDest ? 'URL / Search query' : 'Destination ID (UUID)'}
            </Label>
            <Input
              value={isUrlDest ? form.customUrl : form.destinationId}
              onChange={(e) => {
                if (isUrlDest) {
                  setForm((f) => ({ ...f, customUrl: e.target.value, destinationId: '' }));
                } else {
                  setForm((f) => ({ ...f, destinationId: e.target.value, customUrl: '' }));
                }
              }}
              placeholder={isUrlDest ? '/path or https://…' : 'UUID of target entity'}
              className={(isUrlDest ? getFieldError('customUrl') : getFieldError('destinationId')) ? 'border-destructive' : ''}
            />
            {isUrlDest && getFieldError('customUrl') && <p className="text-[10px] text-destructive">{getFieldError('customUrl')}</p>}
            {!isUrlDest && getFieldError('destinationId') && <p className="text-[10px] text-destructive">{getFieldError('destinationId')}</p>}
          </div>
        )}
      </div>

      {/* ── Badge ── */}
      <div className="space-y-1">
        <Label className="text-xs">Badge Label</Label>
        <Input
          value={form.badge}
          onChange={(e) => setForm((f) => ({ ...f, badge: e.target.value }))}
          placeholder="e.g. New, Sale, ⚡ Hot"
        />
      </div>

      {/* ── Flags ── */}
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
          Active (visible to shoppers)
        </label>
      </div>

      {/* ── Actions ── */}
      <div className="flex gap-2 pt-1">
        <Button size="sm" type="button" onClick={() => {
          const payload = {
            title: form.title || null,
            subtitle: form.subtitle || null,
            badge: form.badge || null,
            imageUrl: form.imageUrl || null,
            mobileImageUrl: form.mobileImageUrl || null,
            imageAssetId: form.imageAssetId || null,
            mobileImageAssetId: form.mobileImageAssetId || null,
            destinationType: form.destinationType === 'none' || form.destinationType === '' ? null : form.destinationType,
            destinationId: form.destinationId || null,
            customUrl: form.customUrl || null,
            openInNewTab: form.openInNewTab,
            isActive: form.isActive,
          };
          onSave(payload as Record<string, unknown>);
        }}>
          Save Item
        </Button>
        <Button size="sm" variant="outline" type="button" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Edit Section page
// ---------------------------------------------------------------------------

export default function EditSectionPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [error, setError] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<{ field: string; message: string }[]>([]);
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

  const handleError = (err: unknown) => {
    setError(getQueryErrorMessage(err));
    const apiError = err as { details?: { field: string; message: string }[] };
    if (apiError && typeof apiError === 'object' && Array.isArray(apiError.details)) {
      setFormErrors(apiError.details);
    } else {
      setFormErrors([]);
    }
  };

  const updateMutation = useMutation({
    mutationFn: (data: unknown) => contentSectionsApi.update(id, data),
    onSuccess: () => { invalidate(); setError(null); setFormErrors([]); },
    onError: handleError,
  });

  const publishMutation = useMutation({
    mutationFn: () => contentSectionsApi.publish(id),
    onSuccess: invalidate,
    onError: handleError,
  });

  const unpublishMutation = useMutation({
    mutationFn: () => contentSectionsApi.unpublish(id),
    onSuccess: invalidate,
    onError: handleError,
  });

  const addItemMutation = useMutation({
    mutationFn: (data: unknown) => contentSectionsApi.addItem(id, data),
    onSuccess: () => { invalidate(); setAddingItem(false); setFormErrors([]); },
    onError: handleError,
  });

  const updateItemMutation = useMutation({
    mutationFn: ({ itemId, data }: { itemId: string; data: unknown }) =>
      contentSectionsApi.updateItem(id, itemId, data),
    onSuccess: () => { invalidate(); setEditingItemId(null); setFormErrors([]); },
    onError: handleError,
  });

  const deleteItemMutation = useMutation({
    mutationFn: (itemId: string) => contentSectionsApi.deleteItem(id, itemId),
    onSuccess: invalidate,
    onError: handleError,
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('Section name is required.');
      return;
    }
    if (form.startAt && form.endAt) {
      if (new Date(form.startAt) >= new Date(form.endAt)) {
        setError('End date must be after start date.');
        return;
      }
    }
    setError(null);
    setFormErrors([]);
    updateMutation.mutate({
      name: form.name.trim(),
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

  const sectionSpec = getSectionSpec(form.type);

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
        <div className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* ── Section settings panel ── */}
        <div className="lg:col-span-1 space-y-4">
          <form onSubmit={handleSave} className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Section Settings</h2>

            <div className="space-y-1.5">
              <Label htmlFor="name" className="text-xs">Name *</Label>
              <Input
                id="name"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="type" className="text-xs">Type</Label>
              <select
                id="type"
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                {SECTION_TYPES.map((t) => (
                  <option key={t} value={t}>{SECTION_TYPE_LABELS[t]}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="title" className="text-xs">Display Title</Label>
              <Input
                id="title"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Visible heading"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="subtitle" className="text-xs">Subtitle</Label>
              <Input
                id="subtitle"
                value={form.subtitle}
                onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
                placeholder="e.g. Starting @ ₹399"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="placement" className="text-xs">Placement</Label>
              <select
                id="placement"
                value={form.placement}
                onChange={(e) => setForm((f) => ({ ...f, placement: e.target.value }))}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                {SECTION_PLACEMENTS.map((p) => (
                  <option key={p} value={p}>{PLACEMENT_LABELS[p]}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Start (UTC)</Label>
                <Input
                  type="datetime-local"
                  value={form.startAt}
                  onChange={(e) => setForm((f) => ({ ...f, startAt: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">End (UTC)</Label>
                <Input
                  type="datetime-local"
                  value={form.endAt}
                  onChange={(e) => setForm((f) => ({ ...f, endAt: e.target.value }))}
                />
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? 'Saving…' : 'Save Changes'}
            </Button>
          </form>

          {/* Image guide for the current section type (in settings panel) */}
          <ImageGuide
            sectionType={form.type}
            sectionName={form.name}
            sectionTitle={form.title}
          />
        </div>

        {/* ── Items panel ── */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">
                {sectionSpec?.itemLabel
                  ? `${sectionSpec.icon} ${section.items.length} ${
                      sectionSpec.itemLabel
                    }${section.items.length !== 1 ? 's' : ''}`
                  : `Section Items (${section.items.length})`}
              </h2>
              {sectionSpec?.imageRequired === 'not_required' && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  This section type is auto-populated — no custom items needed.
                </p>
              )}
            </div>
            <Button size="sm" onClick={() => setAddingItem(true)} disabled={addingItem}>
              <Plus className="mr-1 h-3.5 w-3.5" />Add {sectionSpec?.itemLabel ?? 'Item'}
            </Button>
          </div>

          {addingItem && (
            <ItemForm
              sectionId={id}
              sectionType={form.type}
              sectionName={form.name}
              sectionTitle={form.title}
              onSave={(data) => addItemMutation.mutate(data)}
              onCancel={() => { setAddingItem(false); setFormErrors([]); setError(null); }}
              errors={formErrors}
            />
          )}

          <div className="space-y-2">
            {section.items.map((item) => (
              <div key={item.id}>
                {editingItemId === item.id ? (
                  <ItemForm
                    initial={item}
                    sectionId={id}
                    sectionType={form.type}
                    sectionName={form.name}
                    sectionTitle={form.title}
                    onSave={(data) => updateItemMutation.mutate({ itemId: item.id, data })}
                    onCancel={() => { setEditingItemId(null); setFormErrors([]); setError(null); }}
                    errors={formErrors}
                  />
                ) : (
                  <div className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3">
                    <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground/40" />
                    {item.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrl}
                        alt={item.title ?? ''}
                        className="h-12 w-20 shrink-0 rounded-md object-cover"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{item.title ?? '(Untitled)'}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.destinationType
                          ? `${DEST_LABELS[item.destinationType] ?? item.destinationType}${
                              item.resolvedUrl ? ` → ${item.resolvedUrl}` : ''
                            }`
                          : 'No destination set'}
                      </p>
                    </div>
                    {!item.isActive && <Badge variant="secondary">Inactive</Badge>}
                    <div className="flex shrink-0 gap-1">
                      <Button variant="ghost" size="icon" onClick={() => setEditingItemId(item.id)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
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
              <div className="rounded-xl border border-dashed p-8 text-center">
                <p className="text-sm font-medium text-muted-foreground">
                  {sectionSpec?.imageRequired === 'not_required'
                    ? `${sectionSpec.icon} ${sectionSpec.label} is auto-populated — no items to add.`
                    : `No ${sectionSpec?.itemLabel ?? 'items'} yet.`}
                </p>
                {sectionSpec?.imageRequired !== 'not_required' && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Click &ldquo;Add {sectionSpec?.itemLabel ?? 'Item'}&rdquo; to add your first{' '}
                    {sectionSpec?.imageRequired === 'required' ? 'image and destination' : 'item'}.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
