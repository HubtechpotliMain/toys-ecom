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
    title: 'Race to Victory',
    subtitle: null,
    badge: 'Explore',
    ctaLabel: 'Explore',
    href: '/explore',
    collectionId: null,
    sortOrder,
    overlayOpacity: 0.55,
    textPosition: 'top',
    accentColor: '#FFD400',
    isActive: true,
    startsAt: null,
    endsAt: null,
  };
}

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
        <span className="block truncate text-sm font-medium whitespace-pre-line leading-tight">
          {campaign.title.replace(/\n/g, ' · ')}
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
          title: c.title,
          subtitle: c.subtitle,
          badge: c.badge,
          ctaLabel: c.ctaLabel || 'Explore',
          href: c.href,
          collectionId: c.collectionId,
          sortOrder: i,
          isActive: c.isActive,
          startsAt: c.startsAt,
          endsAt: c.endsAt,
          overlayOpacity: c.overlayOpacity,
          textPosition: c.textPosition,
          accentColor: c.accentColor,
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
        description="Adventure campaign posters — desktop/mobile images, headline, spark highlight, schedule, and drag-to-sort."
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
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1 text-sm">
                      <span className="font-medium">Desktop image</span>
                      <div className="relative aspect-[4/5] overflow-hidden rounded-xl border bg-[#FFF7D6]">
                        {selected.desktopImageUrl ? (
                          <Image src={selected.desktopImageUrl} alt="" fill className="object-cover" />
                        ) : (
                          <span className="flex h-full items-center justify-center text-xs text-muted-foreground">
                            No image
                          </span>
                        )}
                      </div>
                      <Button type="button" size="sm" variant="outline" disabled={uploading === 'desktop'} asChild>
                        <label className="cursor-pointer">
                          <Upload className="mr-1 h-3.5 w-3.5" />
                          {uploading === 'desktop' ? 'Uploading…' : 'Upload'}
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
                      <span className="font-medium">Mobile image (optional)</span>
                      <div className="relative aspect-[4/5] overflow-hidden rounded-xl border bg-[#FFF7D6]">
                        {selected.mobileImageUrl ? (
                          <Image src={selected.mobileImageUrl} alt="" fill className="object-cover" />
                        ) : (
                          <span className="flex h-full items-center justify-center text-xs text-muted-foreground">
                            Uses desktop
                          </span>
                        )}
                      </div>
                      <Button type="button" size="sm" variant="outline" disabled={uploading === 'mobile'} asChild>
                        <label className="cursor-pointer">
                          <Upload className="mr-1 h-3.5 w-3.5" />
                          {uploading === 'mobile' ? 'Uploading…' : 'Upload'}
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

                  <label className="block space-y-1 text-sm">
                    <span className="font-medium">Headline</span>
                    <input
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={selected.title}
                      onChange={(e) => patchSelected({ title: e.target.value })}
                      placeholder="Race to Victory"
                    />
                    <span className="text-xs text-muted-foreground">
                      Multi-line titles still supported for legacy stacked type.
                    </span>
                  </label>
                  <label className="block space-y-1 text-sm">
                    <span className="font-medium">Highlight text (Spark Yellow)</span>
                    <input
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={selected.badge ?? ''}
                      onChange={(e) => patchSelected({ badge: e.target.value || null })}
                      placeholder="Speed"
                      maxLength={40}
                    />
                    <span className="text-xs text-muted-foreground">
                      One short keyword under the headline — not a pill badge.
                    </span>
                  </label>
                  <label className="block space-y-1 text-sm">
                    <span className="font-medium">Subtitle</span>
                    <input
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={selected.subtitle ?? ''}
                      onChange={(e) => patchSelected({ subtitle: e.target.value || null })}
                      placeholder="Track toys for little racers"
                    />
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1 text-sm">
                      <span className="font-medium">CTA label (a11y / analytics)</span>
                      <input
                        className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                        value={selected.ctaLabel}
                        onChange={(e) => patchSelected({ ctaLabel: e.target.value || 'Explore' })}
                      />
                    </label>
                    <label className="block space-y-1 text-sm">
                      <span className="font-medium">Accent color</span>
                      <input
                        className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                        value={selected.accentColor ?? '#FFD400'}
                        onChange={(e) => patchSelected({ accentColor: e.target.value || '#FFD400' })}
                        placeholder="#FFD400"
                      />
                    </label>
                  </div>

                  {/* Live poster preview */}
                  <div className="space-y-1 text-sm">
                    <span className="font-medium">Preview</span>
                    <div className="relative aspect-[3/4] max-w-[220px] overflow-hidden rounded-[20px] border bg-[#F5F1E8]">
                      {(selected.desktopImageUrl || selected.mobileImageUrl) ? (
                        <Image
                          src={selected.desktopImageUrl || selected.mobileImageUrl || ''}
                          alt=""
                          fill
                          className="object-cover"
                        />
                      ) : null}
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(180deg, transparent 42%, rgba(17,24,39,0.55) 78%, rgba(17,24,39,0.8) 100%)',
                        }}
                      />
                      <div className="absolute inset-x-0 top-0 p-4">
                        <p className="font-display text-xl font-bold uppercase leading-none text-white">
                          {selected.title.replace(/\n/g, ' ')}
                        </p>
                        {selected.badge ? (
                          <p
                            className="mt-1 text-sm font-bold uppercase tracking-wide"
                            style={{ color: selected.accentColor || '#FFD400' }}
                          >
                            {selected.badge}
                          </p>
                        ) : null}
                        {selected.subtitle ? (
                          <p className="mt-2 text-xs font-medium text-white/85">{selected.subtitle}</p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <label className="block space-y-1 text-sm">
                    <span className="font-medium">Custom URL</span>
                    <input
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={selected.href}
                      onChange={(e) => patchSelected({ href: e.target.value, collectionId: null })}
                    />
                  </label>
                  <label className="block space-y-1 text-sm">
                    <span className="font-medium">Or link collection</span>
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
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1 text-sm">
                      <span className="font-medium">Text position</span>
                      <select
                        className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                        value={selected.textPosition}
                        onChange={(e) =>
                          patchSelected({
                            textPosition: e.target.value as 'top' | 'center' | 'bottom',
                          })
                        }
                      >
                        <option value="top">Top</option>
                        <option value="center">Center</option>
                        <option value="bottom">Bottom</option>
                      </select>
                    </label>
                    <label className="block space-y-1 text-sm">
                      <span className="font-medium">Overlay opacity ({Math.round(selected.overlayOpacity * 100)}%)</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(selected.overlayOpacity * 100)}
                        onChange={(e) =>
                          patchSelected({ overlayOpacity: Number(e.target.value) / 100 })
                        }
                      />
                    </label>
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
