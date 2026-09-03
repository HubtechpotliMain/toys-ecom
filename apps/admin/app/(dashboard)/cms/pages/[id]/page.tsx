'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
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
import {
  ArrowLeft,
  Eye,
  GripVertical,
  Monitor,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { MediaPickerField } from '@/components/cms/media-picker';
import { SlugField } from '@/components/cms/slug-field';
import { getQueryErrorMessage } from '@/lib/api-client';
import { CmsRichTextEditor } from '@/components/cms/cms-rich-text-editor';
import { cmsExperienceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

type Device = 'desktop' | 'tablet' | 'mobile';

interface CmsBlock {
  id: string;
  componentKey: string;
  props: Record<string, unknown>;
  sortOrder: number;
  visibility?: {
    desktop?: boolean;
    tablet?: boolean;
    mobile?: boolean;
    segmentSlugs?: string[];
  };
  layout?: { padding?: string; background?: string; maxWidth?: string; columns?: number };
  children?: CmsBlock[];
}

interface ComponentDef {
  key: string;
  label: string;
  category: string;
  description?: string;
  phase?: string;
  propSchema?: Record<string, { type: string; required?: boolean; default?: unknown }>;
}

interface PageDetail {
  id: string;
  title: string;
  slug: string;
  status: string;
  pageType: string;
  isPublished: boolean;
  version: number;
  blocks: CmsBlock[];
  content?: string;
}

const DEVICE_WIDTH: Record<Device, string> = {
  desktop: '100%',
  tablet: '768px',
  mobile: '390px',
};

function defaultProps(key: string): Record<string, unknown> {
  switch (key) {
    case 'hero_banner':
      return { title: 'New hero', subtitle: '', imageUrl: '', ctaText: 'Shop now', ctaLink: '/' };
    case 'rich_text':
      return { html: '<p>Write your content…</p>' };
    case 'image_banner':
      return { imageUrl: '', linkUrl: '', alt: '' };
    case 'faq':
      return { heading: 'FAQ', items: [{ question: 'Question?', answer: 'Answer.' }] };
    case 'announcement_bar':
      return { messages: ['Announcement'] };
    case 'product_rail':
      return { title: 'Featured', source: 'featured', limit: 8 };
    case 'newsletter':
      return { heading: 'Stay in the loop', subtitle: '' };
    case 'layout_grid':
      return { columns: 2, gap: 'gap-6' };
    case 'layout_stack':
      return { gap: 'gap-4' };
    case 'video_banner':
      return { title: '', videoUrl: '', ctaText: '', ctaLink: '' };
    case 'custom_html':
      return { html: '<div></div>' };
    default:
      return {};
  }
}

function SortableBlock({
  block,
  selected,
  onSelect,
  onRemove,
  label,
}: {
  block: CmsBlock;
  selected: boolean;
  onSelect: () => void;
  onRemove: () => void;
  label: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-2 rounded-md border bg-background px-2 py-2 ${
        isDragging ? 'opacity-70 shadow-md' : ''
      } ${selected ? 'border-primary ring-1 ring-primary' : 'border-border'}`}
    >
      <button
        type="button"
        className="cursor-grab touch-none text-muted-foreground"
        aria-label="Reorder"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <button type="button" className="flex-1 text-left text-sm" onClick={onSelect}>
        <span className="font-medium">{label}</span>
        <span className="ml-2 text-xs text-muted-foreground">{block.componentKey}</span>
      </button>
      <Button type="button" variant="ghost" size="sm" onClick={onRemove} aria-label="Remove block">
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </li>
  );
}

function BlockPreview({ block, device }: { block: CmsBlock; device: Device }) {
  const vis = block.visibility ?? { desktop: true, tablet: true, mobile: true };
  if (vis[device] === false) return null;
  const p = block.props;

  switch (block.componentKey) {
    case 'hero_banner':
      return (
        <div className="relative overflow-hidden rounded bg-muted p-8 text-center">
          {typeof p.imageUrl === 'string' && p.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
          )}
          <div className="relative space-y-2">
            <h2 className="text-xl font-semibold">{String(p.title ?? 'Hero')}</h2>
            {p.subtitle ? <p className="text-sm text-muted-foreground">{String(p.subtitle)}</p> : null}
            {p.ctaText ? (
              <span className="inline-block rounded bg-primary px-3 py-1 text-xs text-primary-foreground">
                {String(p.ctaText)}
              </span>
            ) : null}
          </div>
        </div>
      );
    case 'rich_text':
    case 'custom_html':
      return (
        <div
          className="prose prose-sm max-w-none p-3"
          dangerouslySetInnerHTML={{ __html: String(p.html ?? '') }}
        />
      );
    case 'image_banner':
      return typeof p.imageUrl === 'string' && p.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.imageUrl} alt={String(p.alt ?? '')} className="w-full rounded object-cover" />
      ) : (
        <div className="flex h-24 items-center justify-center rounded bg-muted text-xs text-muted-foreground">
          Image banner
        </div>
      );
    case 'announcement_bar':
      return (
        <div className="bg-foreground px-3 py-2 text-center text-xs text-background">
          {Array.isArray(p.messages) ? p.messages.join(' · ') : 'Announcement'}
        </div>
      );
    case 'layout_grid':
      return (
        <div
          className={`grid gap-3 p-2 ${Number(p.columns) === 3 ? 'grid-cols-3' : Number(p.columns) === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}
        >
          {(block.children ?? []).map((c) => (
            <div key={c.id} className="rounded border border-dashed p-2">
              <BlockPreview block={c} device={device} />
            </div>
          ))}
          {!block.children?.length && (
            <p className="col-span-full text-xs text-muted-foreground">Empty grid</p>
          )}
        </div>
      );
    case 'layout_stack':
      return (
        <div className="flex flex-col gap-2 p-2">
          {(block.children ?? []).map((c) => (
            <BlockPreview key={c.id} block={c} device={device} />
          ))}
          {!block.children?.length && (
            <p className="text-xs text-muted-foreground">Empty stack</p>
          )}
        </div>
      );
    default:
      return (
        <div className="rounded border border-dashed px-3 py-4 text-xs text-muted-foreground">
          {block.componentKey}
          {p.title ? ` — ${String(p.title)}` : ''}
        </div>
      );
  }
}

export default function CmsPageBuilderPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const qc = useQueryClient();

  const [blocks, setBlocks] = useState<CmsBlock[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [device, setDevice] = useState<Device>('desktop');
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [dirty, setDirty] = useState(false);
  // None of this page's six mutations had an onError, so every failure — a
  // slug conflict, a 500, an expired session — left the button back at its
  // idle label with nothing shown. This is rendered under the header.
  const [mutationError, setMutationError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const { data: page, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cms.pages.detail(id),
    queryFn: async () => {
      const res = await cmsExperienceApi.getPage(id);
      return res.data as PageDetail;
    },
  });

  const { data: components = [] } = useQuery({
    queryKey: queryKeys.cms.components,
    queryFn: async () => {
      const res = await cmsExperienceApi.listComponents();
      return (res.data ?? []) as ComponentDef[];
    },
  });

  useEffect(() => {
    if (!page) return;
    setBlocks((page.blocks as CmsBlock[]) ?? []);
    setTitle(page.title);
    setSlug(page.slug ?? '');
    setDirty(false);
  }, [page]);

  const labelMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of components) m.set(c.key, c.label);
    return m;
  }, [components]);

  const selected = blocks.find((b) => b.id === selectedId) ?? null;

  const saveMutation = useMutation({
    mutationFn: async () => {
      await cmsExperienceApi.updatePage(id, { title, slug });
      return cmsExperienceApi.saveBlocks(id, blocks);
    },
    onSuccess: () => {
      setDirty(false);
      setMutationError(null);
      void qc.invalidateQueries({ queryKey: queryKeys.cms.pages.detail(id) });
      void qc.invalidateQueries({ queryKey: queryKeys.cms.pages.all });
    },
    onError: (err) => setMutationError(getQueryErrorMessage(err)),
  });

  const publishMutation = useMutation({
    // Always flush before publishing rather than trusting the `dirty` flag read
    // from a render closure — a click landing in the same tick as a keystroke
    // used to publish the pre-edit blocks. Saving is cheap and idempotent here.
    mutationFn: async () => {
      await cmsExperienceApi.updatePage(id, { title, slug });
      await cmsExperienceApi.saveBlocks(id, blocks);
      return cmsExperienceApi.publishPage(id);
    },
    onSuccess: () => {
      setDirty(false);
      setMutationError(null);
      void qc.invalidateQueries({ queryKey: queryKeys.cms.pages.detail(id) });
      // Publishing from here never refreshed the list, so its Status column
      // stayed stale until a manual reload.
      void qc.invalidateQueries({ queryKey: queryKeys.cms.pages.all });
    },
    onError: (err) => setMutationError(getQueryErrorMessage(err)),
  });

  const unpublishMutation = useMutation({
    mutationFn: () => cmsExperienceApi.unpublishPage(id),
    onSuccess: () => {
      setMutationError(null);
      void qc.invalidateQueries({ queryKey: queryKeys.cms.pages.detail(id) });
      void qc.invalidateQueries({ queryKey: queryKeys.cms.pages.all });
    },
    onError: (err) => setMutationError(getQueryErrorMessage(err)),
  });

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setBlocks((items) => {
      const oldIndex = items.findIndex((i) => i.id === active.id);
      const newIndex = items.findIndex((i) => i.id === over.id);
      return arrayMove(items, oldIndex, newIndex).map((b, i) => ({ ...b, sortOrder: i }));
    });
    setDirty(true);
  }

  function addSection(comp: ComponentDef) {
    const block: CmsBlock = {
      id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      componentKey: comp.key,
      props: defaultProps(comp.key),
      sortOrder: blocks.length,
      visibility: { desktop: true, tablet: true, mobile: true },
      children: comp.category === 'layout' ? [] : undefined,
    };
    setBlocks((prev) => [...prev, block]);
    setSelectedId(block.id);
    setDirty(true);
  }

  function updateSelectedProps(patch: Record<string, unknown>) {
    if (!selectedId) return;
    setBlocks((prev) =>
      prev.map((b) => (b.id === selectedId ? { ...b, props: { ...b.props, ...patch } } : b)),
    );
    setDirty(true);
  }

  function updateVisibility(key: Device, value: boolean) {
    if (!selectedId) return;
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === selectedId
          ? { ...b, visibility: { desktop: true, tablet: true, mobile: true, ...b.visibility, [key]: value } }
          : b,
      ),
    );
    setDirty(true);
  }

  function removeBlock(blockId: string) {
    setBlocks((prev) => prev.filter((b) => b.id !== blockId).map((b, i) => ({ ...b, sortOrder: i })));
    if (selectedId === blockId) setSelectedId(null);
    setDirty(true);
  }

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  const library = components;

  return (
    <>
      <PageHeader
        title={isLoading ? 'Loading…' : title || 'Page builder'}
        description={page ? `/${page.slug} · v${page.version} · ${page.status}` : 'Visual editor'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild>
              <Link href="/cms/pages">
                <ArrowLeft className="mr-1 h-4 w-4" />
                Back
              </Link>
            </Button>
            <Button
              variant="outline"
              disabled={!dirty || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? 'Saving…' : dirty ? 'Save draft' : 'Saved'}
            </Button>
            <Button
              disabled={publishMutation.isPending || unpublishMutation.isPending}
              onClick={() => publishMutation.mutate()}
            >
              {publishMutation.isPending ? 'Publishing…' : page?.isPublished ? 'Republish' : 'Publish'}
            </Button>
            {page?.isPublished ? (
              <Button
                variant="outline"
                disabled={publishMutation.isPending || unpublishMutation.isPending}
                onClick={() => unpublishMutation.mutate()}
              >
                {unpublishMutation.isPending ? 'Working…' : 'Unpublish'}
              </Button>
            ) : null}
          </div>
        }
      />

      {mutationError ? (
        <p className="mb-3 text-sm text-destructive" role="alert">
          {mutationError}
        </p>
      ) : null}

      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="min-w-[220px] flex-1 space-y-1">
          <Label htmlFor="page-title">Title</Label>
          <Input
            id="page-title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setDirty(true);
            }}
          />
        </div>
        {/* Slug was not editable here at all, so a page stuck with a generated
            slug could never be given a real URL. */}
        <div className="min-w-[220px] flex-1 space-y-1">
          <SlugField
            title={title}
            slug={slug}
            autoFromTitle={false}
            onSlugChange={(next) => {
              setSlug(next);
              setDirty(true);
            }}
            publicPathPrefix="/pages"
          />
        </div>
        <div className="flex gap-1 rounded-md border p-1">
          {(
            [
              ['desktop', Monitor],
              ['tablet', Tablet],
              ['mobile', Smartphone],
            ] as const
          ).map(([d, Icon]) => (
            <Button
              key={d}
              type="button"
              size="sm"
              variant={device === d ? 'default' : 'ghost'}
              onClick={() => setDevice(d)}
              aria-label={d}
            >
              <Icon className="h-4 w-4" />
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[220px_1fr_280px]">
        {/* Section library */}
        <Card className="h-fit">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Sections</CardTitle>
          </CardHeader>
          <CardContent className="max-h-[70vh] space-y-1 overflow-y-auto">
            {library.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => addSection(c)}
                className="w-full rounded-md border px-2 py-2 text-left text-sm hover:bg-muted"
              >
                <span className="font-medium">{c.label}</span>
                <span className="mt-0.5 block text-[11px] text-muted-foreground">{c.category}</span>
              </button>
            ))}
          </CardContent>
        </Card>

        {/* Canvas */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Blocks</CardTitle>
            </CardHeader>
            <CardContent>
              {blocks.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Add a section from the library to start building.
                </p>
              ) : (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                  <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                    <ul className="space-y-2">
                      {blocks.map((b) => (
                        <SortableBlock
                          key={b.id}
                          block={b}
                          selected={selectedId === b.id}
                          label={labelMap.get(b.componentKey) ?? b.componentKey}
                          onSelect={() => setSelectedId(b.id)}
                          onRemove={() => removeBlock(b.id)}
                        />
                      ))}
                    </ul>
                  </SortableContext>
                </DndContext>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Eye className="h-4 w-4" />
                Preview
              </CardTitle>
              <Badge variant="outline">{device}</Badge>
            </CardHeader>
            <CardContent>
              <div className="mx-auto overflow-hidden rounded-md border bg-background transition-all"
                style={{ width: DEVICE_WIDTH[device], maxWidth: '100%' }}
              >
                <div className="min-h-[240px] space-y-3 p-3">
                  {blocks.map((b) => (
                    <div
                      key={b.id}
                      className={selectedId === b.id ? 'ring-2 ring-primary rounded' : ''}
                      onClick={() => setSelectedId(b.id)}
                      role="presentation"
                    >
                      <BlockPreview block={b} device={device} />
                    </div>
                  ))}
                  {!blocks.length && (
                    <p className="py-16 text-center text-sm text-muted-foreground">Nothing to preview</p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Inspector */}
        <Card className="h-fit">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Inspector</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!selected ? (
              <p className="text-sm text-muted-foreground">Select a block to edit props.</p>
            ) : (
              <>
                <div>
                  <Badge variant="secondary">{selected.componentKey}</Badge>
                </div>

                {('title' in selected.props || selected.componentKey === 'hero_banner' || selected.componentKey === 'product_rail') && (
                  <div className="space-y-1">
                    <Label>Title</Label>
                    <Input
                      value={String(selected.props.title ?? '')}
                      onChange={(e) => updateSelectedProps({ title: e.target.value })}
                    />
                  </div>
                )}

                {'subtitle' in selected.props && (
                  <div className="space-y-1">
                    <Label>Subtitle</Label>
                    <Input
                      value={String(selected.props.subtitle ?? '')}
                      onChange={(e) => updateSelectedProps({ subtitle: e.target.value })}
                    />
                  </div>
                )}

                {'html' in selected.props && (
                  <div className="space-y-1">
                    <Label>{selected.componentKey === 'custom_html' ? 'HTML (advanced)' : 'Content'}</Label>
                    <CmsRichTextEditor
                      value={String(selected.props.html ?? '')}
                      onChange={(html) => updateSelectedProps({ html })}
                      mediaUsage={{ entityType: 'cms_page', entityId: id, field: `block:${selected.id}:html` }}
                      minHeight="160px"
                    />
                  </div>
                )}

                {selected.componentKey === 'faq' && (
                  <div className="space-y-2">
                    <Label>FAQ items</Label>
                    {(Array.isArray(selected.props.items) ? selected.props.items : []).map(
                      (item: { question?: string; answer?: string }, idx: number) => (
                        <div key={idx} className="space-y-2 rounded-md border p-2">
                          <Input
                            placeholder="Question"
                            value={String(item.question ?? '')}
                            onChange={(e) => {
                              const items = [...(Array.isArray(selected.props.items) ? selected.props.items : [])];
                              items[idx] = { ...item, question: e.target.value };
                              updateSelectedProps({ items });
                            }}
                          />
                          <textarea
                            className="min-h-[60px] w-full rounded-md border bg-background px-3 py-2 text-sm"
                            placeholder="Answer"
                            value={String(item.answer ?? '')}
                            onChange={(e) => {
                              const items = [...(Array.isArray(selected.props.items) ? selected.props.items : [])];
                              items[idx] = { ...item, answer: e.target.value };
                              updateSelectedProps({ items });
                            }}
                          />
                        </div>
                      ),
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const items = [...(Array.isArray(selected.props.items) ? selected.props.items : [])];
                        items.push({ question: 'New question?', answer: 'Answer.' });
                        updateSelectedProps({ items });
                      }}
                    >
                      Add FAQ item
                    </Button>
                  </div>
                )}

                {selected.componentKey === 'announcement_bar' && (
                  <div className="space-y-2">
                    <Label>Messages</Label>
                    {(Array.isArray(selected.props.messages) ? selected.props.messages : ['']).map(
                      (msg: string, idx: number) => (
                        <Input
                          key={idx}
                          value={String(msg)}
                          onChange={(e) => {
                            const messages = [...(Array.isArray(selected.props.messages) ? selected.props.messages : [])];
                            messages[idx] = e.target.value;
                            updateSelectedProps({ messages });
                          }}
                        />
                      ),
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const messages = [...(Array.isArray(selected.props.messages) ? selected.props.messages : [])];
                        messages.push('New announcement');
                        updateSelectedProps({ messages });
                      }}
                    >
                      Add message
                    </Button>
                  </div>
                )}
                {('imageUrl' in selected.props || selected.componentKey === 'hero_banner' || selected.componentKey === 'image_banner') && (
                  <MediaPickerField
                    label="Image"
                    value={String(selected.props.imageUrl ?? '')}
                    usage={{ entityType: 'cms_page', entityId: id, field: `block:${selected.id}:imageUrl` }}
                    onChange={(url) => updateSelectedProps({ imageUrl: url })}
                  />
                )}

                {'ctaText' in selected.props && (
                  <div className="space-y-1">
                    <Label>CTA text</Label>
                    <Input
                      value={String(selected.props.ctaText ?? '')}
                      onChange={(e) => updateSelectedProps({ ctaText: e.target.value })}
                    />
                  </div>
                )}

                {'ctaLink' in selected.props && (
                  <div className="space-y-1">
                    <Label>CTA link</Label>
                    <Input
                      value={String(selected.props.ctaLink ?? '')}
                      onChange={(e) => updateSelectedProps({ ctaLink: e.target.value })}
                    />
                  </div>
                )}

                {'videoUrl' in selected.props && (
                  <div className="space-y-1">
                    <Label>Video URL</Label>
                    <Input
                      value={String(selected.props.videoUrl ?? '')}
                      onChange={(e) => updateSelectedProps({ videoUrl: e.target.value })}
                    />
                  </div>
                )}

                {'columns' in selected.props && (
                  <div className="space-y-1">
                    <Label>Columns</Label>
                    <Input
                      type="number"
                      min={1}
                      max={4}
                      value={Number(selected.props.columns ?? 2)}
                      onChange={(e) => updateSelectedProps({ columns: Number(e.target.value) || 2 })}
                    />
                  </div>
                )}

                <div className="space-y-2 border-t pt-3">
                  <Label>Visibility</Label>
                  {(['desktop', 'tablet', 'mobile'] as Device[]).map((d) => (
                    <label key={d} className="flex items-center gap-2 text-sm capitalize">
                      <input
                        type="checkbox"
                        checked={selected.visibility?.[d] !== false}
                        onChange={(e) => updateVisibility(d, e.target.checked)}
                      />
                      {d}
                    </label>
                  ))}
                  <div className="space-y-1 pt-2">
                    <Label>Segment slugs (personalization)</Label>
                    <Input
                      placeholder="vip,new-parents (empty = everyone)"
                      value={(selected.visibility?.segmentSlugs ?? []).join(',')}
                      onChange={(e) => {
                        const segmentSlugs = e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean);
                        setBlocks((prev) =>
                          prev.map((b) =>
                            b.id === selectedId
                              ? {
                                  ...b,
                                  visibility: {
                                    desktop: true,
                                    tablet: true,
                                    mobile: true,
                                    ...b.visibility,
                                    segmentSlugs,
                                  },
                                }
                              : b,
                          ),
                        );
                        setDirty(true);
                      }}
                    />
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <GovernancePanel pageId={id} />
    </>
  );
}

function GovernancePanel({ pageId }: { pageId: string }) {
  const qc = useQueryClient();
  const [locale, setLocale] = useState('hi');
  const [previewUrl, setPreviewUrl] = useState('');

  const { data: versions = [] } = useQuery({
    queryKey: queryKeys.cms.pages.versions(pageId),
    queryFn: async () => {
      const res = await cmsExperienceApi.listVersions(pageId);
      return (res.data ?? []) as Array<{ version: number; createdAt: string; title: string }>;
    },
  });

  const { data: translations = [] } = useQuery({
    queryKey: queryKeys.cms.translations(pageId),
    queryFn: async () => {
      const res = await cmsExperienceApi.listTranslations(pageId);
      return (res.data ?? []) as Array<{ locale: string; title: string; translationStatus: string; isPublished: boolean }>;
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (version: number) => cmsExperienceApi.restoreVersion(pageId, version),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.cms.pages.detail(pageId) });
      void qc.invalidateQueries({ queryKey: queryKeys.cms.pages.versions(pageId) });
    },
  });

  const previewMutation = useMutation({
    mutationFn: () => cmsExperienceApi.createPreviewToken(pageId, { hours: 48 }),
    onSuccess: (res) => {
      const row = res.data as { token?: string; previewPath?: string } | null;
      const path = row?.previewPath ?? (row?.token ? `/preview/${row.token}` : '');
      const web = process.env.NEXT_PUBLIC_WEB_URL ?? 'http://localhost:3000';
      setPreviewUrl(`${web}${path}`);
    },
  });

  const translateMutation = useMutation({
    mutationFn: () => cmsExperienceApi.aiTranslate(pageId, locale),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.cms.translations(pageId) }),
  });

  const scheduleMutation = useMutation({
    mutationFn: (scheduledAt: string) => cmsExperienceApi.schedulePage(pageId, scheduledAt),
  });

  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-3">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Versions / rollback</CardTitle>
        </CardHeader>
        <CardContent className="max-h-48 space-y-2 overflow-y-auto">
          {versions.slice(0, 8).map((v) => (
            <div key={v.version} className="flex items-center justify-between gap-2 text-sm">
              <span>
                v{v.version} · {v.title}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={restoreMutation.isPending}
                onClick={() => restoreMutation.mutate(v.version)}
              >
                Restore
              </Button>
            </div>
          ))}
          {!versions.length && <p className="text-xs text-muted-foreground">No snapshots yet</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Preview & schedule</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button size="sm" onClick={() => previewMutation.mutate()} disabled={previewMutation.isPending}>
            {previewMutation.isPending ? 'Creating…' : 'Create preview link'}
          </Button>
          {previewUrl && (
            <a href={previewUrl} target="_blank" rel="noreferrer" className="block truncate text-xs text-primary underline">
              {previewUrl}
            </a>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const when = new Date(Date.now() + 3600_000).toISOString();
              scheduleMutation.mutate(when);
            }}
          >
            Schedule +1h
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Locales</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input value={locale} onChange={(e) => setLocale(e.target.value)} className="w-20" />
            <Button size="sm" disabled={translateMutation.isPending} onClick={() => translateMutation.mutate()}>
              AI translate
            </Button>
          </div>
          <ul className="space-y-1 text-xs">
            {translations.map((t) => (
              <li key={t.locale}>
                {t.locale}: {t.title} ({t.translationStatus}
                {t.isPublished ? ', live' : ''})
              </li>
            ))}
            {!translations.length && <li className="text-muted-foreground">No translations</li>}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
