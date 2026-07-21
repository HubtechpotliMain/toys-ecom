'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ImageIcon, Upload } from 'lucide-react';
import type { MediaAssetItem } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@repo/ui/sheet';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { mediaApi } from '@/lib/api';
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
}

export function MediaPicker({
  open,
  onOpenChange,
  onSelect,
  usage,
  title = 'Select media',
}: MediaPickerProps) {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.media.list({ q: search, limit: 48 }),
    queryFn: async () => {
      const res = await mediaApi.list({ q: search || undefined, limit: 48 });
      return res.data;
    },
    enabled: open,
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const res = await mediaApi.upload(file);
      const asset = (res as { data?: MediaAssetItem }).data ?? (res as MediaAssetItem);
      return asset;
    },
    onSuccess: (asset) => {
      if (asset?.id) void handleSelect(asset);
    },
  });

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

  const items = data?.items ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-xl">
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
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-2 text-sm hover:bg-muted">
            <Upload className="h-4 w-4" />
            Upload
            <Input
              type="file"
              accept="image/*,video/*"
              className="hidden"
              disabled={uploadMutation.isPending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) uploadMutation.mutate(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <div className="mt-4 flex-1 overflow-y-auto">
          {isError ? (
            <ErrorState onRetry={() => refetch()} />
          ) : isLoading ? (
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="aspect-square animate-pulse rounded-md bg-muted" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No assets found</p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {items.map((asset) => {
                const thumb =
                  asset.variants?.find((v) => v.type === 'thumbnail')?.url ?? asset.url;
                const isImage = asset.mimeType?.startsWith('image/');
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => void handleSelect(asset)}
                    className="group relative aspect-square overflow-hidden rounded-md border bg-muted text-left hover:ring-2 hover:ring-primary"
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
                        <span className="truncate w-full text-center">{asset.filename}</span>
                      </div>
                    )}
                    <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1 py-0.5 text-[10px] text-white opacity-0 group-hover:opacity-100">
                      {asset.filename}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {uploadMutation.isPending && (
          <p className="mt-2 text-xs text-muted-foreground">Uploading…</p>
        )}
        <div className="mt-4 flex justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Compact trigger showing current image URL or placeholder */
export function MediaPickerField({
  label,
  value,
  onChange,
  usage,
}: {
  label: string;
  value?: string;
  onChange: (url: string, asset?: MediaPickerSelection) => void;
  usage?: MediaPickerProps['usage'];
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <div className="flex items-center gap-3">
        {value ? (
          <div className="relative h-14 w-14 overflow-hidden rounded border">
            <Image src={value} alt="" fill className="object-cover" unoptimized />
          </div>
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded border bg-muted">
            <ImageIcon className="h-5 w-5 text-muted-foreground" />
          </div>
        )}
        <div className="flex flex-col gap-1">
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
            {value ? 'Change' : 'Choose from DAM'}
          </Button>
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-auto px-0 text-xs text-muted-foreground"
              onClick={() => onChange('')}
            >
              Clear
            </Button>
          )}
        </div>
      </div>
      <MediaPicker
        open={open}
        onOpenChange={setOpen}
        usage={usage}
        onSelect={(asset) => onChange(asset.url, asset)}
      />
    </div>
  );
}
