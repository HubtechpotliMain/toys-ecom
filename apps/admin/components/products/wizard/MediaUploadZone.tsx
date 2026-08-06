'use client';

import { useCallback, useRef, useState } from 'react';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/utils';
import { mapWithConcurrency, uploadMediaWithProgress } from '@/lib/media-upload';
import { pimApi, plmApi } from '@/lib/api';
import { Upload, Check, AlertCircle, RotateCcw } from 'lucide-react';

type MediaRow = {
  id?: string;
  assetId: string;
  role: string;
  url?: string;
  sortOrder: number;
};

type UploadItem = {
  id: string;
  file: File;
  previewUrl: string;
  progress: number;
  status: 'queued' | 'uploading' | 'done' | 'error';
  error?: string;
  result?: MediaRow;
};

const CONCURRENCY = 3;

export function MediaUploadZone({
  productId,
  mediaCount,
  legacyImages,
  onMediaAdded,
  onLegacyRefresh,
  onError,
  onSuccess,
}: {
  productId: string;
  mediaCount: number;
  legacyImages: Array<{ url: string; alt?: string | null }>;
  onMediaAdded: (rows: MediaRow[]) => void;
  onLegacyRefresh: () => void;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const updateItem = useCallback((id: string, patch: Partial<UploadItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);

  const processFiles = useCallback(
    async (files: File[]) => {
      if (!files.length) return;

      const newItems: UploadItem[] = files.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        progress: 0,
        status: 'queued' as const,
      }));

      setItems((prev) => [...prev, ...newItems]);

      let sortBase = mediaCount;
      const uploadedRows: MediaRow[] = [];
      let legacyCount = 0;
      let errorCount = 0;

      await mapWithConcurrency(newItems, CONCURRENCY, async (item) => {
        updateItem(item.id, { status: 'uploading', progress: 0 });
        try {
          const asset = await uploadMediaWithProgress(item.file, (pct) => {
            updateItem(item.id, { progress: pct });
          });

          const url = asset.publicUrl ?? asset.url;
          const assetId = asset.id;

          if (assetId) {
            const sortOrder = sortBase++;
            await pimApi.addMedia(productId, {
              assetId,
              role: 'gallery',
              sortOrder,
            });
            const row: MediaRow = { assetId, role: 'gallery', url, sortOrder };
            updateItem(item.id, { status: 'done', progress: 100, result: row });
            uploadedRows.push(row);
            return;
          }

          if (url) {
            const existing = legacyImages.map((i) => ({ url: i.url, alt: i.alt ?? null }));
            await plmApi.setImages(productId, [
              ...existing,
              { url, alt: item.file.name.replace(/\.[^.]+$/, '') },
            ]);
            updateItem(item.id, { status: 'done', progress: 100 });
            legacyCount += 1;
            return;
          }

          throw new Error('Upload returned no asset id or URL');
        } catch (e) {
          errorCount += 1;
          const message = e instanceof Error ? e.message : 'Upload failed';
          updateItem(item.id, { status: 'error', error: message });
        }
      });

      if (uploadedRows.length) onMediaAdded(uploadedRows);
      if (legacyCount) onLegacyRefresh();
      if (uploadedRows.length || legacyCount) {
        onSuccess(`${uploadedRows.length + legacyCount} image(s) uploaded`);
      }
      if (errorCount) onError(`${errorCount} upload(s) failed — retry below`);
    },
    [legacyImages, mediaCount, onError, onLegacyRefresh, onMediaAdded, onSuccess, productId, updateItem],
  );

  const onPick = (fileList: FileList | null) => {
    if (!fileList?.length) return;
    void processFiles(Array.from(fileList).filter((f) => f.type.startsWith('image/')));
  };

  const retryItem = async (item: UploadItem) => {
    updateItem(item.id, { status: 'uploading', progress: 0, error: undefined });
    try {
      const asset = await uploadMediaWithProgress(item.file, (pct) => updateItem(item.id, { progress: pct }));
      const url = asset.publicUrl ?? asset.url;
      const assetId = asset.id;
      if (assetId) {
        const sortOrder = mediaCount;
        await pimApi.addMedia(productId, { assetId, role: 'gallery', sortOrder });
        const row: MediaRow = { assetId, role: 'gallery', url, sortOrder };
        updateItem(item.id, { status: 'done', progress: 100, result: row });
        onMediaAdded([row]);
        onSuccess('Image uploaded');
      }
    } catch (e) {
      updateItem(item.id, {
        status: 'error',
        error: e instanceof Error ? e.message : 'Upload failed',
      });
      onError('Retry failed');
    }
  };

  const activeUploads = items.filter((it) => it.status === 'uploading' || it.status === 'queued');

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          onPick(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors',
          dragOver ? 'border-amber-400 bg-amber-50/50' : 'border-muted-foreground/25 hover:border-muted-foreground/40 hover:bg-muted/30',
          activeUploads.length > 0 && 'pointer-events-none opacity-60',
        )}
      >
        <Upload className="h-8 w-8 text-muted-foreground" aria-hidden />
        <p className="text-sm font-medium">Drop images here or click to upload</p>
        <p className="text-xs text-muted-foreground">PNG, WebP, JPG · up to ~40MB each</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            onPick(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {items.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {items.map((item) => (
            <div key={item.id} className="relative overflow-hidden rounded-lg border bg-muted/20">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.previewUrl} alt="" className="aspect-square w-full object-cover" />
              {item.status === 'uploading' || item.status === 'queued' ? (
                <div className="absolute inset-0 flex flex-col items-center justify-end bg-black/40 p-2">
                  <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-white/30">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-300 ease-out"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-white">
                    {item.status === 'queued' ? 'Waiting…' : `${item.progress}%`}
                  </span>
                </div>
              ) : null}
              {item.status === 'done' ? (
                <div className="absolute right-1.5 top-1.5 rounded-full bg-emerald-500 p-0.5 text-white">
                  <Check className="h-3 w-3" aria-hidden />
                </div>
              ) : null}
              {item.status === 'error' ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-red-950/70 p-2 text-center">
                  <AlertCircle className="h-4 w-4 text-red-200" aria-hidden />
                  <p className="text-[10px] text-red-100">{item.error ?? 'Failed'}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 gap-1 px-2 text-[10px]"
                    onClick={(e) => {
                      e.stopPropagation();
                      void retryItem(item);
                    }}
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden />
                    Retry
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={activeUploads.length > 0}
        onClick={() => inputRef.current?.click()}
      >
        {activeUploads.length > 0 ? `Uploading ${activeUploads.length}…` : 'Upload images'}
      </Button>
    </div>
  );
}
