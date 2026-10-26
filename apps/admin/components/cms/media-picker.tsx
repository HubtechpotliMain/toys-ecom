'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, ImageIcon, Loader2, Upload } from 'lucide-react';
import type { MediaAssetItem } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@repo/ui/sheet';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { ApiError, mediaApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export interface MediaPickerSelection {
  id: string;
  url: string;
  filename: string;
  altText?: string | null;
}

interface MediaPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (asset: MediaPickerSelection) => void;
  /** When set, registers DAM usage after selection */
  usage?: { entityType: string; entityId: string; field: string };
  title?: string;
  /** Restrict the library (and the upload input) to images, e.g. for banners. */
  imagesOnly?: boolean;
}

const PAGE_SIZE = 48;

function truncateUrl(url: string, max = 36) {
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

export function MediaPicker({
  open,
  onOpenChange,
  onSelect,
  usage,
  title = 'Select media',
  imagesOnly = false,
}: MediaPickerProps) {
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  // Paged (not first-page-only) so assets beyond the newest 48 stay reachable.
  // staleTime 0 + refetch-on-mount: the picker must reflect uploads made on
  // the Media Library page or in another picker instance when it opens.
  const { data, isLoading, isError, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: queryKeys.media.list({
        picker: true,
        q: search,
        assetType: imagesOnly ? 'image' : undefined,
        limit: PAGE_SIZE,
      }),
      initialPageParam: 1,
      queryFn: async ({ pageParam }) => {
        const res = await mediaApi.list({
          q: search || undefined,
          assetType: imagesOnly ? 'image' : undefined,
          page: pageParam,
          limit: PAGE_SIZE,
        });
        return res.data;
      },
      getNextPageParam: (last) =>
        last && last.page * last.limit < last.total ? last.page + 1 : undefined,
      enabled: open,
      staleTime: 0,
      refetchOnMount: 'always',
    });

  // Kept so a failed upload can be retried with the same file instead of
  // making the operator find it in the file dialog again.
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const res = await mediaApi.upload(file);
      const asset = (res as { data?: MediaAssetItem }).data ?? (res as MediaAssetItem);
      if (!asset?.id || !asset.url) {
        // The API stores the asset under `publicUrl` internally but every read
        // path maps it to `url`; if this ever fires again the upload contract
        // has drifted from GET /media, so say that rather than blaming the file.
        throw new Error(
          'The upload finished but the server did not return a usable asset URL. The file may be in the library — search for it, or try again.',
        );
      }
      return asset;
    },
    onSuccess: (asset) => {
      setPendingFile(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.media.all });
      if (asset?.id) void handleSelect(asset);
    },
  });

  function startUpload(file: File) {
    if (uploadMutation.isPending) return;
    setPendingFile(file);
    uploadMutation.mutate(file);
  }

  async function handleSelect(asset: MediaAssetItem) {
    if (usage) {
      try {
        await mediaApi.registerUsage(asset.id, usage);
      } catch {
        // usage tracking is best-effort
      }
    }
    onSelect({
      id: asset.id,
      url: asset.url,
      filename: asset.filename,
      altText: asset.altText,
    });
    onOpenChange(false);
  }

  const uploadError =
    uploadMutation.error instanceof ApiError
      ? uploadMutation.error.message
      : uploadMutation.error instanceof Error
        ? uploadMutation.error.message
        : uploadMutation.isError
          ? 'Upload failed. Try again.'
          : null;

  const items = data?.pages.flatMap((p) => p?.items ?? []) ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex h-full max-h-[100dvh] w-full flex-col gap-0 p-0 sm:max-w-xl"
      >
        <div className="shrink-0 border-b px-6 py-4">
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
          </SheetHeader>
          <div className="mt-4 flex items-center gap-2">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search assets…"
              className="flex-1"
            />
            <label
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-2 text-sm hover:bg-muted ${
                uploadMutation.isPending ? 'pointer-events-none opacity-60' : ''
              }`}
            >
              {uploadMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {uploadMutation.isPending ? 'Uploading…' : 'Upload'}
              <Input
                type="file"
                accept={imagesOnly ? 'image/*' : 'image/*,video/*'}
                className="hidden"
                disabled={uploadMutation.isPending}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) startUpload(file);
                  // Clearing the input lets the same file be picked again after
                  // a failure, and stops a re-render replaying the last choice.
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {/*
            An indeterminate indicator, deliberately: this is a single
            multipart POST and the API reports no byte progress, so a
            percentage here would be invented. The filename is shown instead so
            a slow upload is still legible as "this file, still going".
          */}
          {uploadMutation.isPending ? (
            <p
              className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"
              role="status"
              aria-live="polite"
            >
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              <span className="truncate">
                Uploading{pendingFile ? ` ${pendingFile.name}` : ''} to the media library…
              </span>
            </p>
          ) : null}
          {uploadError ? (
            <div className="mt-2 flex items-start gap-2 text-xs text-destructive" role="alert">
              <span className="flex-1">{uploadError}</span>
              {pendingFile ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-6 shrink-0 px-2 text-xs"
                  onClick={() => startUpload(pendingFile)}
                >
                  Retry
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {isError ? (
            <ErrorState onRetry={() => refetch()} />
          ) : isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="aspect-square animate-pulse rounded-md bg-muted" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No assets found. Upload an image to get started.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {items.map((asset) => {
                const thumb =
                  asset.variants?.find((v) => v.type === 'thumbnail')?.url ?? asset.url;
                const isImage = asset.mimeType?.startsWith('image/');
                return (
                  <div
                    key={asset.id}
                    className="group relative overflow-hidden rounded-md border bg-muted text-left"
                  >
                    <button
                      type="button"
                      onClick={() => void handleSelect(asset)}
                      className="relative block aspect-square w-full hover:ring-2 hover:ring-primary"
                      disabled={uploadMutation.isPending}
                    >
                      {isImage ? (
                        <Image
                          src={thumb}
                          alt={asset.altText ?? asset.filename}
                          fill
                          className="object-cover"
                          unoptimized
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-1 p-2 text-xs text-muted-foreground">
                          <ImageIcon className="h-6 w-6" />
                          <span className="w-full truncate text-center">{asset.filename}</span>
                        </div>
                      )}
                    </button>
                    <div className="space-y-1 border-t bg-background p-2">
                      <p className="truncate text-[11px] font-medium">{asset.filename}</p>
                      <div className="flex items-center gap-1">
                        <p className="min-w-0 flex-1 truncate text-[10px] text-muted-foreground">
                          {truncateUrl(asset.url)}
                        </p>
                        <button
                          type="button"
                          className="inline-flex shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                          title="Copy URL"
                          aria-label={`Copy URL for ${asset.filename}`}
                          onClick={async (e) => {
                            e.stopPropagation();
                            const ok = await copyText(asset.url);
                            if (ok) {
                              setCopiedId(asset.id);
                              window.setTimeout(() => setCopiedId(null), 1500);
                            }
                          }}
                        >
                          {copiedId === asset.id ? (
                            <Check className="h-3.5 w-3.5 text-success" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {hasNextPage ? (
            <div className="mt-4 flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
              >
                {isFetchingNextPage ? 'Loading…' : 'Load more'}
              </Button>
            </div>
          ) : null}
        </div>

        <div className="shrink-0 border-t px-6 py-3">
          <div className="flex justify-end">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={uploadMutation.isPending}
            >
              Cancel
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Field trigger with larger preview and clear browse/upload CTA */
export function MediaPickerField({
  label,
  value,
  onChange,
  usage,
  helpText,
  imagesOnly,
}: {
  label: string;
  value?: string;
  onChange: (url: string, asset?: MediaPickerSelection) => void;
  usage?: MediaPickerProps['usage'];
  helpText?: string;
  imagesOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-3">
      {label ? <p className="text-sm font-medium">{label}</p> : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {value ? (
          <div className="relative h-40 w-40 shrink-0 overflow-hidden rounded-lg border bg-muted/30">
            <Image src={value} alt="" fill className="object-contain p-2" unoptimized />
          </div>
        ) : (
          <div className="flex h-40 w-40 shrink-0 flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/20 text-muted-foreground">
            <ImageIcon className="h-8 w-8" />
            <span className="px-2 text-center text-xs">No image yet</span>
          </div>
        )}
        <div className="flex flex-col gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
            {value ? 'Change image' : 'Upload or choose image'}
          </Button>
          {value ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-auto justify-start px-0 text-xs text-muted-foreground"
              onClick={() => onChange('')}
            >
              Clear image
            </Button>
          ) : null}
          <p className="max-w-xs text-xs text-muted-foreground">
            {helpText ?? 'Browse the media library or upload from your computer. Recommended: 1000×1000 transparent PNG/WebP.'}
          </p>
        </div>
      </div>
      <MediaPicker
        open={open}
        onOpenChange={setOpen}
        usage={usage}
        imagesOnly={imagesOnly}
        onSelect={(asset) => onChange(asset.url, asset)}
      />
    </div>
  );
}
