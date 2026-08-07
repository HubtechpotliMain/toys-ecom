'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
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
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ArrowLeft, GripVertical, Plus, Trash2, Upload } from 'lucide-react';
import type {
  AdminAdventureCampaignRow,
  AdminAdventureSectionPayload,
  AdventureSectionConfig,
} from '@repo/types';
import { DEFAULT_ADVENTURE_SECTION_CONFIG } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { FormCheckbox, FormInput, FormTextarea } from '@/components/forms';
import { homepageApi, mediaApi, collectionsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';

type SettingsForm = AdventureSectionConfig;

function newCampaign(sortOrder: number): AdminAdventureCampaignRow {
  return {
    id: crypto.randomUUID(),
    desktopImageUrl: null,
    mobileImageUrl: null,
    title: `Banner ${sortOrder + 1}`,
    subtitle: null,
    badge: null,
    ctaLabel: 'Explore',
    href: '/explore',
    collectionId: null,
    sortOrder,
    overlayOpacity: 0.45,
    textPosition: 'bottom',
    accentColor: '#FFD400',
    isActive: true,
    startsAt: null,
    endsAt: null,
  };
}

/** Upload size guide — keep artwork consistent across grid + carousel */
const IMAGE_SIZE_GUIDE = {
  desktop: { label: 'Desktop', width: 720, height: 960, ratio: '3:4' },
  mobile: { label: 'Mobile', width: 750, height: 1000, ratio: '3:4' },
} as const;

function SortableCampaignRow({
  campaign,
  selected,
  onSelect,
  onToggle,
  onRemove,
}: {
  campaign: AdminAdventureCampaignRow;
  selected: boolean;
  onSelect: () => void;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: campaign.id,
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-2 rounded-md border bg-background px-3 py-2 ${
        isDragging ? 'opacity-70 shadow-soft' : ''
      } ${selected ? 'border-joy-400 ring-1 ring-joy-200' : 'border-border/60'}`}
    >
      <button
        type="button"
        className="cursor-grab touch-none text-muted-foreground"
        aria-label={`Reorder ${campaign.title}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <button type="button" className="min-w-0 flex-1 text-left" onClick={onSelect}>
        <span className="block truncate text-sm font-medium leading-tight">
          {campaign.ctaLabel?.trim() || campaign.title.replace(/\n/g, ' ') || 'Banner'}
          {!campaign.ctaLabel?.trim() ? (
            <span className="ml-1 text-xs font-normal text-muted-foreground">(no CTA)</span>
          ) : null}
        </span>
        <span className="block truncate text-xs text-muted-foreground">{campaign.href}</span>
      </button>
      <label className="flex items-center gap-1 text-xs text-muted-foreground">
        <input type="checkbox" checked={campaign.isActive} onChange={onToggle} />
        On
      </label>
      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={onRemove} aria-label="Remove">
        <Trash2 className="h-4 w-4" />
      </Button>
    </li>
  );
}

export default function ChooseYourAdventureAdminPage() {
  const queryClient = getQueryClient();
  const [campaigns, setCampaigns] = useState<AdminAdventureCampaignRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploading, setUploading] = useState<'desktop' | 'mobile' | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.homepage.chooseYourAdventure,
    queryFn: async () => {
      const res = await homepageApi.getChooseYourAdventure();
      return res.data as AdminAdventureSectionPayload;
    },
  });

  const collectionsQuery = useQuery({
    queryKey: ['collections', 'adventure-picker'],
    queryFn: async () => {
      const res = await collectionsApi.list({ limit: 100 });
      return (res.data as { items?: Array<{ id: string; name: string; slug: string }> })?.items
        ?? (Array.isArray(res.data) ? (res.data as Array<{ id: string; name: string; slug: string }>) : []);
    },
  });

  const { control, handleSubmit, reset, formState: { isDirty } } = useForm<SettingsForm>({
    defaultValues: DEFAULT_ADVENTURE_SECTION_CONFIG,
  });

  useEffect(() => {
    if (!data) return;
    reset(data.config);
    setCampaigns(data.campaigns);
    if (!selectedId && data.campaigns[0]) setSelectedId(data.campaigns[0].id);
  }, [data, reset, selectedId]);

  const selected = useMemo(
    () => campaigns.find((c) => c.id === selectedId) ?? null,
    [campaigns, selectedId],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const saveMutation = useMutation({
    mutationFn: async (config: SettingsForm) => {
      const res = await homepageApi.updateChooseYourAdventure({
        config,
        campaigns: campaigns.map((c, i) => ({
          desktopImageUrl: c.desktopImageUrl,
          mobileImageUrl: c.mobileImageUrl,
          title: c.title?.trim() || c.ctaLabel?.trim() || `Banner ${i + 1}`,
          subtitle: null,
          badge: null,
          ctaLabel: (c.ctaLabel ?? '').trim(),
          href: c.href,
          collectionId: c.collectionId,
          sortOrder: i,
          isActive: c.isActive,
          startsAt: c.startsAt,
          endsAt: c.endsAt,
          overlayOpacity: 0.45,
          textPosition: 'bottom' as const,
          accentColor: '#FFD400',
        })),
      });
      return res.data as AdminAdventureSectionPayload;
    },
    onSuccess: (payload) => {
      queryClient.setQueryData(queryKeys.homepage.chooseYourAdventure, payload);
      void queryClient.invalidateQueries({ queryKey: queryKeys.homepage.config });
      reset(payload.config);
      setCampaigns(payload.campaigns);
    },
  });

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setCampaigns((items) => {
      const oldIndex = items.findIndex((i) => i.id === active.id);
      const newIndex = items.findIndex((i) => i.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return items;
      return arrayMove(items, oldIndex, newIndex).map((c, sortOrder) => ({ ...c, sortOrder }));
    });
  };

  const patchSelected = (patch: Partial<AdminAdventureCampaignRow>) => {
    if (!selectedId) return;
    setCampaigns((rows) => rows.map((r) => (r.id === selectedId ? { ...r, ...patch } : r)));
  };

  const uploadImage = async (kind: 'desktop' | 'mobile', file: File) => {
    setUploading(kind);
    try {
      const res = await mediaApi.upload(file);
      const payload = res as {
        data?: { publicUrl?: string; url?: string; asset?: { publicUrl?: string } };
        publicUrl?: string;
      };
      const url =
        payload.data?.publicUrl
        ?? payload.data?.url
        ?? payload.data?.asset?.publicUrl
        ?? payload.publicUrl;
      if (!url) throw new Error('Upload did not return a URL');
      if (kind === 'desktop') patchSelected({ desktopImageUrl: url });
      else patchSelected({ mobileImageUrl: url });
    } finally {
      setUploading(null);
    }
  };

  if (isLoading) {
    return (
      <>
        <PageHeader title="Choose Your Adventure" description="Loading…" />
        <p className="text-sm text-muted-foreground">Loading section…</p>
      </>
    );
  }

  if (isError) {
    return (
      <>
        <PageHeader title="Choose Your Adventure" description="Could not load section" />
        <ErrorState message={(error as Error)?.message ?? 'Failed to load'} onRetry={() => void refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Choose Your Adventure"
        description="Adventure banners — desktop/mobile images, CTA, schedule. Drag to sort."
        actions={
          <Button asChild variant="outline">
            <Link href="/homepage">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Homepage
            </Link>
          </Button>
        }
      />

      <form
        className="space-y-6"
        onSubmit={handleSubmit((values) => saveMutation.mutate(values))}
      >
        <Card>
          <CardHeader>
            <CardTitle>Section settings</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <FormCheckbox control={control} name="enabled" label="Enabled on storefront" />
            <FormCheckbox control={control} name="showDecorations" label="Show decorations" />
            <FormInput control={control} name="heading" label="Heading" />
            <FormInput control={control} name="viewAllLabel" label="View All label" />
            <FormInput control={control} name="viewAllHref" label="View All href" />
            <div className="md:col-span-2">
              <FormTextarea control={control} name="subtitle" label="Subtitle" rows={2} />
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle>Campaigns</CardTitle>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const c = newCampaign(campaigns.length);
                  setCampaigns((rows) => [...rows, c]);
                  setSelectedId(c.id);
                }}
              >
                <Plus className="mr-1 h-4 w-4" />
                Add
              </Button>
            </CardHeader>
            <CardContent>
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext items={campaigns.map((c) => c.id)} strategy={verticalListSortingStrategy}>
                  <ul className="space-y-2">
                    {campaigns.map((campaign) => (
                      <SortableCampaignRow
                        key={campaign.id}
                        campaign={campaign}
                        selected={campaign.id === selectedId}
                        onSelect={() => setSelectedId(campaign.id)}
                        onToggle={() =>
                          setCampaigns((rows) =>
                            rows.map((r) =>
                              r.id === campaign.id ? { ...r, isActive: !r.isActive } : r,
                            ),
                          )
                        }
                        onRemove={() => {
                          setCampaigns((rows) => rows.filter((r) => r.id !== campaign.id));
                          if (selectedId === campaign.id) setSelectedId(null);
                        }}
                      />
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
              {!campaigns.length ? (
                <p className="text-sm text-muted-foreground">No campaigns yet — add one to get started.</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Edit campaign</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {!selected ? (
                <p className="text-sm text-muted-foreground">Select a campaign to edit.</p>
              ) : (
                <>
                  <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2.5 text-xs text-muted-foreground">
                    <p className="font-medium text-foreground">Image size guide</p>
                    <ul className="mt-1.5 space-y-1">
                      <li>
                        <strong className="text-foreground">Desktop:</strong>{' '}
                        {IMAGE_SIZE_GUIDE.desktop.width}×{IMAGE_SIZE_GUIDE.desktop.height}px (
                        {IMAGE_SIZE_GUIDE.desktop.ratio}) — portrait for 5-up grid
                      </li>
                      <li>
                        <strong className="text-foreground">Mobile:</strong>{' '}
                        {IMAGE_SIZE_GUIDE.mobile.width}×{IMAGE_SIZE_GUIDE.mobile.height}px (
                        {IMAGE_SIZE_GUIDE.mobile.ratio}) — portrait for peek carousel
                      </li>
                    </ul>
                    <p className="mt-1.5">
                      Export JPG/WebP · put headline text in the artwork · keep faces/toys in the center safe zone.
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1 text-sm">
                      <span className="font-medium">Desktop banner</span>
                      <span className="block text-xs text-muted-foreground">
                        {IMAGE_SIZE_GUIDE.desktop.width}×{IMAGE_SIZE_GUIDE.desktop.height}px ·{' '}
                        {IMAGE_SIZE_GUIDE.desktop.ratio}
                      </span>
                      <div className="relative aspect-[3/4] overflow-hidden rounded-xl border bg-[#FFF7D6]">
                        {selected.desktopImageUrl ? (
                          <Image src={selected.desktopImageUrl} alt="" fill className="object-cover" />
                        ) : (
                          <span className="flex h-full items-center justify-center px-2 text-center text-xs text-muted-foreground">
                            Upload {IMAGE_SIZE_GUIDE.desktop.width}×{IMAGE_SIZE_GUIDE.desktop.height}
                          </span>
                        )}
                      </div>
                      <Button type="button" size="sm" variant="outline" disabled={uploading === 'desktop'} asChild>
                        <label className="cursor-pointer">
                          <Upload className="mr-1 h-3.5 w-3.5" />
                          {uploading === 'desktop' ? 'Uploading…' : 'Upload desktop'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void uploadImage('desktop', file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </Button>
                    </label>
                    <label className="block space-y-1 text-sm">
                      <span className="font-medium">Mobile banner</span>
                      <span className="block text-xs text-muted-foreground">
                        {IMAGE_SIZE_GUIDE.mobile.width}×{IMAGE_SIZE_GUIDE.mobile.height}px ·{' '}
                        {IMAGE_SIZE_GUIDE.mobile.ratio} · optional (falls back to desktop)
                      </span>
                      <div className="relative aspect-[3/4] overflow-hidden rounded-xl border bg-[#FFF7D6]">
                        {selected.mobileImageUrl ? (
                          <Image src={selected.mobileImageUrl} alt="" fill className="object-cover" />
                        ) : (
                          <span className="flex h-full items-center justify-center px-2 text-center text-xs text-muted-foreground">
                            Upload {IMAGE_SIZE_GUIDE.mobile.width}×{IMAGE_SIZE_GUIDE.mobile.height}
                          </span>
                        )}
                      </div>
                      <Button type="button" size="sm" variant="outline" disabled={uploading === 'mobile'} asChild>
                        <label className="cursor-pointer">
                          <Upload className="mr-1 h-3.5 w-3.5" />
                          {uploading === 'mobile' ? 'Uploading…' : 'Upload mobile'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void uploadImage('mobile', file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </Button>
                    </label>
                  </div>

                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={Boolean(selected.ctaLabel?.trim())}
                      onChange={(e) => {
                        if (e.target.checked) {
                          patchSelected({
                            ctaLabel: 'Explore',
                            title: selected.title || 'Explore',
                          });
                        } else {
                          patchSelected({ ctaLabel: '' });
                        }
                      }}
                    />
                    <span className="font-medium">Show Explore button</span>
                  </label>
                  <p className="text-xs text-muted-foreground -mt-2">
                    When enabled, the button sits below the banner image (not over it).
                  </p>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1 text-sm">
                      <span className="font-medium">CTA button label</span>
                      <input
                        className="h-10 w-full rounded-md border bg-background px-3 text-sm disabled:opacity-50"
                        value={selected.ctaLabel}
                        disabled={!selected.ctaLabel?.trim()}
                        onChange={(e) => {
                          const ctaLabel = e.target.value;
                          patchSelected({
                            ctaLabel,
                            title: selected.title || ctaLabel || `Banner`,
                          });
                        }}
                        placeholder="Explore"
                        maxLength={40}
                      />
                    </label>
                    <label className="block space-y-1 text-sm">
                      <span className="font-medium">Destination URL</span>
                      <input
                        className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                        value={selected.href}
                        onChange={(e) => patchSelected({ href: e.target.value, collectionId: null })}
                        placeholder="/explore"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1 text-sm">
                    <span className="font-medium">Or link a collection</span>
                    <select
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={selected.collectionId ?? ''}
                      onChange={(e) => {
                        const id = e.target.value || null;
                        const col = collectionsQuery.data?.find((c) => c.id === id);
                        patchSelected({
                          collectionId: id,
                          href: col ? `/collections/${col.slug}` : selected.href,
                        });
                      }}
                    >
                      <option value="">— None —</option>
                      {(collectionsQuery.data ?? []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1 text-sm">
                      <span className="font-medium">Starts at</span>
                      <input
                        type="datetime-local"
                        className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                        value={selected.startsAt ? selected.startsAt.slice(0, 16) : ''}
                        onChange={(e) =>
                          patchSelected({
                            startsAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                          })
                        }
                      />
                    </label>
                    <label className="block space-y-1 text-sm">
                      <span className="font-medium">Ends at</span>
                      <input
                        type="datetime-local"
                        className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                        value={selected.endsAt ? selected.endsAt.slice(0, 16) : ''}
                        onChange={(e) =>
                          patchSelected({
                            endsAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                          })
                        }
                      />
                    </label>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Leave dates empty for always-on. Banner only appears between start and end when set.
                  </p>

                  {/* Banner preview — CTA below image when enabled */}
                  <div className="space-y-1 text-sm">
                    <span className="font-medium">Preview</span>
                    <div className="max-w-[200px] overflow-hidden rounded-[12px] border bg-white shadow-sm">
                      <div className="relative aspect-[3/4] bg-[#F5F1E8]">
                        {(selected.desktopImageUrl || selected.mobileImageUrl) ? (
                          <Image
                            src={selected.desktopImageUrl || selected.mobileImageUrl || ''}
                            alt=""
                            fill
                            className="object-cover"
                          />
                        ) : null}
                      </div>
                      {selected.ctaLabel?.trim() ? (
                        <div className="flex justify-center px-2 py-2.5">
                          <span className="rounded-full bg-[#111827] px-3.5 py-1.5 text-[10px] font-bold tracking-wide text-white">
                            {selected.ctaLabel.replace(/\s*→\s*$/, '')} →
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? 'Saving…' : 'Save section'}
          </Button>
          {isDirty || saveMutation.isSuccess ? (
            <span className="text-sm text-muted-foreground">
              {saveMutation.isSuccess ? 'Saved.' : 'Unsaved settings changes'}
            </span>
          ) : null}
          {saveMutation.isError ? (
            <span className="text-sm text-destructive">
              {(saveMutation.error as Error)?.message ?? 'Save failed'}
            </span>
          ) : null}
        </div>
      </form>
    </>
  );
}
