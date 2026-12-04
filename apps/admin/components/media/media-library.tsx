'use client';

import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import {
  Copy,
  Folder,
  Grid3X3,
  Heart,
  LayoutList,
  RefreshCw,
  Star,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type { MediaAssetItem, MediaFolderItem, MediaStorageAnalytics } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Badge } from '@repo/ui/badge';
import { GlassCard } from '@repo/ui/glass-card';
import { FileUpload } from '@repo/ui/file-upload';
import { Skeleton } from '@repo/ui/skeleton';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@repo/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@repo/ui/tabs';
import { PageHeader } from '@/components/page-header';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { mediaApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { AiProviderHint } from '@/components/ai/ai-provider-hint';

type ViewMode = 'grid' | 'list';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function truncateUrl(url: string, max = 40) {
  if (url.length <= max) return url;
  return `${url.slice(0, max - 1)}…`;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function CopyUrlButton({
  url,
  className,
}: {
  url: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={copied ? 'Copied' : 'Copy URL'}
      className={className}
      onClick={async (e) => {
        e.stopPropagation();
        const ok = await copyText(url);
        if (ok) {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        }
      }}
    >
      {copied ? (
        <span className="text-[10px] font-medium text-success">Copied</span>
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
    </button>
  );
}

async function sha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function AssetPreview({ asset, size = 48 }: { asset: MediaAssetItem; size?: number }) {
  const thumb = asset.variants.find((v) => v.type === 'thumbnail')?.url ?? asset.url;
  if (asset.mimeType.startsWith('image/')) {
    return (
      <Image
        src={thumb}
        alt={asset.altText ?? asset.filename}
        width={size}
        height={size}
        className="rounded object-cover"
        unoptimized
      />
    );
  }
  if (asset.mimeType.startsWith('video/')) {
    return (
      <div
        className="flex items-center justify-center rounded bg-muted text-xs font-medium text-muted-foreground"
        style={{ width: size, height: size }}
      >
        MP4
      </div>
    );
  }
  return (
    <div
      className="flex items-center justify-center rounded bg-muted text-xs font-medium text-muted-foreground"
      style={{ width: size, height: size }}
    >
      DOC
    </div>
  );
}

function AnalyticsBar({ analytics }: { analytics: MediaStorageAnalytics }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <GlassCard title="Total assets" className="p-4">
        <p className="text-2xl font-semibold">{analytics.totalAssets.toLocaleString()}</p>
        <p className="text-sm text-muted-foreground">{formatBytes(analytics.totalBytes)} stored</p>
      </GlassCard>
      <GlassCard title="By type" className="p-4">
        <p className="text-sm text-muted-foreground">
          {analytics.imageCount} images · {analytics.videoCount} videos · {analytics.documentCount} docs
        </p>
      </GlassCard>
      <GlassCard title="Unused" className="p-4">
        <p className="text-2xl font-semibold">{analytics.unusedCount}</p>
        <p className="text-sm text-muted-foreground">Not linked to any entity</p>
      </GlassCard>
      <GlassCard title="Est. storage cost" className="p-4">
        <p className="text-2xl font-semibold">${analytics.estimatedCostUsd}</p>
        <p className="text-sm text-muted-foreground">R2 monthly estimate</p>
      </GlassCard>
    </div>
  );
}

function AssetDetailSheet({
  asset,
  open,
  onClose,
  onRefresh,
}: {
  asset: MediaAssetItem | null;
  open: boolean;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<Record<string, unknown> | null>(null);

  const versionsQuery = useQuery({
    queryKey: queryKeys.media.versions(asset?.id ?? ''),
    queryFn: async () => {
      const res = await mediaApi.getVersions(asset!.id);
      return res.data ?? [];
    },
    enabled: !!asset && open,
  });

  const usagesQuery = useQuery({
    queryKey: queryKeys.media.usages(asset?.id ?? ''),
    queryFn: async () => {
      const res = await mediaApi.getUsages(asset!.id);
      return res.data ?? [];
    },
    enabled: !!asset && open,
  });

  const updateMutation = useMutation({
    mutationFn: async (patch: Record<string, unknown>) => {
      if (!asset) return;
      await mediaApi.update(asset.id, patch);
    },
    onSuccess: onRefresh,
  });

  const aiMutation = useMutation({
    mutationFn: async () => {
      if (!asset) return;
      setAiLoading(true);
      const res = await mediaApi.generateAi(asset.id, ['alt_text', 'caption', 'seo_filename', 'tags']);
      setAiSuggestion(res.data as Record<string, unknown>);
    },
    onSettled: () => setAiLoading(false),
  });

  const applyAiMutation = useMutation({
    mutationFn: async () => {
      if (!asset || !aiSuggestion) return;
      await mediaApi.applyAi(asset.id, aiSuggestion);
      setAiSuggestion(null);
    },
    onSuccess: onRefresh,
  });

  if (!asset) return null;

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="truncate pr-8">{asset.filename}</SheetTitle>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          <div className="flex justify-center rounded-lg border bg-muted/30 p-4">
            <AssetPreview asset={asset} size={200} />
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium">Alt text</label>
              <Input
                defaultValue={asset.altText ?? ''}
                onBlur={(e) => {
                  if (e.target.value !== (asset.altText ?? '')) {
                    updateMutation.mutate({ altText: e.target.value });
                  }
                }}
              />
            </div>
            <div>
              <label className="text-sm font-medium">Caption</label>
              <Input
                defaultValue={asset.caption ?? ''}
                onBlur={(e) => {
                  if (e.target.value !== (asset.caption ?? '')) {
                    updateMutation.mutate({ caption: e.target.value });
                  }
                }}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {asset.tags.map((tag) => (
                <Badge key={tag} variant="secondary">{tag}</Badge>
              ))}
            </div>
            <div className="text-sm text-muted-foreground">
              <p>{asset.mimeType} · {formatBytes(asset.sizeBytes)}</p>
              {asset.width && asset.height ? <p>{asset.width} × {asset.height}px</p> : null}
              <p>Used in {asset.usageCount} place{asset.usageCount === 1 ? '' : 's'}</p>
            </div>

            <div>
              <label className="text-sm font-medium">URL</label>
              <div className="mt-1 flex gap-2">
                <Input readOnly value={asset.url} className="font-mono text-xs" />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  onClick={async () => {
                    await copyText(asset.url);
                  }}
                >
                  <Copy className="mr-1 h-4 w-4" /> Copy
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => updateMutation.mutate({ isFavorite: !asset.isFavorite })}
            >
              <Heart className={`mr-1 h-4 w-4 ${asset.isFavorite ? 'fill-red-500 text-red-500' : ''}`} />
              {asset.isFavorite ? 'Unfavorite' : 'Favorite'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => aiMutation.mutate()} disabled={aiLoading}>
              <Wand2 className="mr-1 h-4 w-4" />
              {aiLoading ? 'Generating…' : 'AI suggest'}
            </Button>
            <AiProviderHint task="alt_text" className="self-center" />
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await mediaApi.copy(asset.id);
                onRefresh();
              }}
            >
              <Copy className="mr-1 h-4 w-4" /> Duplicate
            </Button>
          </div>

          {aiSuggestion ? (
            <GlassCard title="AI suggestions" className="p-4">
              <pre className="mb-3 max-h-40 overflow-auto text-xs">{JSON.stringify(aiSuggestion, null, 2)}</pre>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => applyAiMutation.mutate()} disabled={applyAiMutation.isPending}>
                  Apply
                </Button>
                <Button size="sm" variant="outline" onClick={() => setAiSuggestion(null)}>Dismiss</Button>
              </div>
            </GlassCard>
          ) : null}

          <Tabs defaultValue="variants">
            <TabsList>
              <TabsTrigger value="variants">Variants</TabsTrigger>
              <TabsTrigger value="versions">Versions</TabsTrigger>
              <TabsTrigger value="usages">Usages</TabsTrigger>
            </TabsList>
            <TabsContent value="variants" className="space-y-2">
              {asset.variants.length ? asset.variants.map((v) => (
                <div key={v.type} className="flex items-center justify-between text-sm">
                  <span className="font-medium capitalize">{v.type}</span>
                  <span className="text-muted-foreground">
                    {v.width}×{v.height}
                  </span>
                </div>
              )) : (
                <p className="text-sm text-muted-foreground">Processing variants…</p>
              )}
            </TabsContent>
            <TabsContent value="versions" className="space-y-2">
              {(versionsQuery.data as Array<{ versionNumber: number; filename: string }> | undefined)?.map((v) => (
                <div key={v.versionNumber} className="text-sm">
                  v{v.versionNumber} — {v.filename}
                </div>
              )) ?? <p className="text-sm text-muted-foreground">No versions</p>}
            </TabsContent>
            <TabsContent value="usages" className="space-y-2">
              {(usagesQuery.data as Array<{ entityType: string; entityId: string; field: string }> | undefined)?.map((u) => (
                <div key={`${u.entityType}-${u.entityId}`} className="text-sm">
                  {u.entityType} / {u.field}
                </div>
              )) ?? <p className="text-sm text-muted-foreground">Not used anywhere</p>}
            </TabsContent>
          </Tabs>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function MediaLibrary() {
  const queryClient = getQueryClient();
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [detailAsset, setDetailAsset] = useState<MediaAssetItem | null>(null);
  const [showTrash, setShowTrash] = useState(false);
  const [showFavorites, setShowFavorites] = useState(false);
  const [assetType, setAssetType] = useState<string>('');
  const [page, setPage] = useState(1);
  const [newFolderName, setNewFolderName] = useState('');

  const listParams = useMemo(() => ({
    q: search || undefined,
    folderId: selectedFolder ?? undefined,
    trashed: showTrash,
    isFavorite: showFavorites ? true : undefined,
    assetType: assetType || undefined,
    page,
    limit: 48,
    sort: 'created_at',
    order: 'desc',
  }), [search, selectedFolder, showTrash, showFavorites, assetType, page]);

  const assetsQuery = useQuery({
    queryKey: queryKeys.media.list(listParams),
    queryFn: async () => {
      const res = await mediaApi.list(listParams);
      return res.data ?? { items: [], total: 0, page: 1, limit: 48 };
    },
  });

  const foldersQuery = useQuery({
    queryKey: queryKeys.media.folders('all'),
    queryFn: async () => {
      const res = await mediaApi.listFolders();
      return (res.data ?? []) as MediaFolderItem[];
    },
  });

  const analyticsQuery = useQuery({
    queryKey: queryKeys.media.analytics(),
    queryFn: async () => {
      const res = await mediaApi.getStorageAnalytics();
      return res.data as MediaStorageAnalytics;
    },
  });

  const refreshAll = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.media.all });
  }, [queryClient]);

  const uploadMutation = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        const hash = await sha256(file);
        await mediaApi.upload(file, {
          folderId: selectedFolder ?? undefined,
          sha256: hash,
        });
      }
    },
    onSuccess: refreshAll,
  });

  const bulkTrashMutation = useMutation({
    mutationFn: (ids: string[]) => mediaApi.bulkTrash(ids),
    onSuccess: () => {
      setSelectedIds(new Set());
      refreshAll();
    },
  });

  const createFolderMutation = useMutation({
    mutationFn: async () => {
      await mediaApi.createFolder({ name: newFolderName, parentId: selectedFolder ?? undefined });
      setNewFolderName('');
    },
    onSuccess: refreshAll,
  });

  const items = assetsQuery.data?.items ?? [];
  const total = assetsQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 48));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <>
      <PageHeader
        title="Media Library"
        description="Enterprise digital asset management for Khilona Junction"
        actions={
          <Button variant="outline" size="sm" onClick={() => refreshAll()}>
            <RefreshCw className="mr-1 h-4 w-4" /> Refresh
          </Button>
        }
      />

      {analyticsQuery.data ? <div className="mb-6"><AnalyticsBar analytics={analyticsQuery.data} /></div> : null}

      <div className="mb-6 grid gap-6 lg:grid-cols-[240px_1fr]">
        <GlassCard className="p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Folder className="h-4 w-4" /> Folders
          </h3>
          <div className="space-y-1">
            <button
              type="button"
              className={`w-full rounded px-2 py-1.5 text-left text-sm hover:bg-muted ${!selectedFolder && !showTrash && !showFavorites ? 'bg-muted font-medium' : ''}`}
              onClick={() => { setSelectedFolder(null); setShowTrash(false); setShowFavorites(false); }}
            >
              All assets
            </button>
            <button
              type="button"
              className={`w-full rounded px-2 py-1.5 text-left text-sm hover:bg-muted ${showFavorites ? 'bg-muted font-medium' : ''}`}
              onClick={() => { setShowFavorites(true); setShowTrash(false); setSelectedFolder(null); }}
            >
              <Star className="mr-1 inline h-3.5 w-3.5" /> Favorites
            </button>
            <button
              type="button"
              className={`w-full rounded px-2 py-1.5 text-left text-sm hover:bg-muted ${showTrash ? 'bg-muted font-medium' : ''}`}
              onClick={() => { setShowTrash(true); setShowFavorites(false); setSelectedFolder(null); }}
            >
              <Trash2 className="mr-1 inline h-3.5 w-3.5" /> Trash
            </button>
            {(foldersQuery.data ?? []).map((folder) => (
              <button
                key={folder.id}
                type="button"
                className={`w-full rounded px-2 py-1.5 text-left text-sm hover:bg-muted ${selectedFolder === folder.id ? 'bg-muted font-medium' : ''}`}
                onClick={() => { setSelectedFolder(folder.id); setShowTrash(false); setShowFavorites(false); }}
              >
                {folder.name}
                <span className="ml-1 text-muted-foreground">({folder.assetCount})</span>
              </button>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <Input
              placeholder="New folder"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              className="h-8 text-sm"
            />
            <Button
              size="sm"
              disabled={!newFolderName.trim() || createFolderMutation.isPending}
              onClick={() => createFolderMutation.mutate()}
            >
              +
            </Button>
          </div>
        </GlassCard>

        <div className="space-y-4">
          <FileUpload
            multiple
            accept="image/*,video/mp4,video/webm,application/pdf"
            onFiles={(files) => uploadMutation.mutate(files)}
            className="border-white/20 bg-white/50 backdrop-blur dark:bg-black/20"
          />
          {uploadMutation.isPending ? (
            <p className="text-sm text-muted-foreground">Uploading files…</p>
          ) : null}
          {uploadMutation.isError ? (
            <p className="text-sm text-destructive">
              Upload failed: {uploadMutation.error instanceof Error ? uploadMutation.error.message : 'Unknown error'}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <SearchInput value={search} onChange={setSearch} placeholder="Search assets…" className="max-w-xs" />
            <select
              className="h-9 rounded-md border bg-background px-2 text-sm"
              value={assetType}
              onChange={(e) => setAssetType(e.target.value)}
            >
              <option value="">All types</option>
              <option value="image">Images</option>
              <option value="video">Videos</option>
              <option value="document">Documents</option>
            </select>
            <div className="ml-auto flex gap-1">
              <Button variant={viewMode === 'grid' ? 'default' : 'outline'} size="icon" onClick={() => setViewMode('grid')}>
                <Grid3X3 className="h-4 w-4" />
              </Button>
              <Button variant={viewMode === 'list' ? 'default' : 'outline'} size="icon" onClick={() => setViewMode('list')}>
                <LayoutList className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {selectedIds.size > 0 ? (
            <div className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2">
              <span className="text-sm font-medium">{selectedIds.size} selected</span>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => bulkTrashMutation.mutate([...selectedIds])}
                disabled={bulkTrashMutation.isPending}
              >
                <Trash2 className="mr-1 h-4 w-4" /> Delete
              </Button>
              <Button size="sm" variant="outline" onClick={() => setSelectedIds(new Set())}>
                <X className="mr-1 h-4 w-4" /> Clear
              </Button>
            </div>
          ) : null}

          {assetsQuery.isError ? (
            <ErrorState onRetry={() => assetsQuery.refetch()} />
          ) : assetsQuery.isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {Array.from({ length: 12 }).map((_, i) => (
                <Skeleton key={i} className="aspect-square rounded-lg" />
              ))}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {items.map((asset) => (
                <div
                  key={asset.id}
                  className={`group relative cursor-pointer overflow-hidden rounded-lg border bg-card transition hover:shadow-md ${selectedIds.has(asset.id) ? 'ring-2 ring-primary' : ''}`}
                  onClick={() => setDetailAsset(asset)}
                >
                  <div
                    className="absolute left-2 top-2 z-10"
                    onClick={(e) => { e.stopPropagation(); toggleSelect(asset.id); }}
                  >
                    <input type="checkbox" checked={selectedIds.has(asset.id)} readOnly className="h-4 w-4" />
                  </div>
                  {asset.isFavorite ? (
                    <Heart className="absolute right-2 top-2 z-10 h-4 w-4 fill-red-500 text-red-500" />
                  ) : null}
                  <div className="flex aspect-square items-center justify-center bg-muted/30 p-2">
                    <AssetPreview asset={asset} size={120} />
                  </div>
                  <div className="space-y-0.5 p-2">
                    <div className="truncate text-xs font-medium">{asset.filename}</div>
                    <div className="flex items-center gap-1">
                      <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-muted-foreground" title={asset.url}>
                        {truncateUrl(asset.url, 28)}
                      </span>
                      <CopyUrlButton
                        url={asset.url}
                        className="inline-flex shrink-0 items-center justify-center rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y rounded-lg border">
              {items.map((asset) => (
                <div
                  key={asset.id}
                  className="flex cursor-pointer items-center gap-3 p-3 hover:bg-muted/50"
                  onClick={() => setDetailAsset(asset)}
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.has(asset.id)}
                    onChange={() => toggleSelect(asset.id)}
                    onClick={(e) => e.stopPropagation()}
                  />
                  <AssetPreview asset={asset} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{asset.filename}</p>
                    <p className="text-xs text-muted-foreground">{asset.mimeType} · {formatBytes(asset.sizeBytes)}</p>
                    <div className="mt-0.5 flex items-center gap-1">
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground" title={asset.url}>
                        {truncateUrl(asset.url, 48)}
                      </span>
                      <CopyUrlButton
                        url={asset.url}
                        className="inline-flex shrink-0 items-center justify-center rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      />
                    </div>
                  </div>
                  {asset.isFavorite ? <Heart className="h-4 w-4 fill-red-500 text-red-500" /> : null}
                </div>
              ))}
            </div>
          )}

          {items.length === 0 && !assetsQuery.isLoading ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16 text-center">
              <Upload className="mb-3 h-10 w-10 text-muted-foreground" />
              <p className="font-medium">No assets yet</p>
              <p className="text-sm text-muted-foreground">Upload images, videos, or documents to get started</p>
            </div>
          ) : null}

          {totalPages > 1 ? (
            <div className="flex items-center justify-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <AssetDetailSheet
        asset={detailAsset}
        open={!!detailAsset}
        onClose={() => setDetailAsset(null)}
        onRefresh={refreshAll}
      />
    </>
  );
}
