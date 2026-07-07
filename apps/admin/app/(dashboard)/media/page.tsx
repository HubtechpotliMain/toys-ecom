'use client';

import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import Image from 'next/image';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { mediaApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';
import { getQueryClient } from '@/lib/query-client';

interface MediaRow {
  id: string;
  filename: string;
  url: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const columns: ColumnDef<MediaRow>[] = [
  {
    accessorKey: 'preview',
    header: 'Preview',
    cell: ({ row }) =>
      row.original.mimeType.startsWith('image/') ? (
        <Image
          src={row.original.url}
          alt={row.original.filename}
          width={48}
          height={48}
          className="rounded object-cover"
        />
      ) : (
        <div className="flex h-12 w-12 items-center justify-center rounded bg-muted text-xs">
          File
        </div>
      ),
  },
  { accessorKey: 'filename', header: 'Filename' },
  { accessorKey: 'mimeType', header: 'Type' },
  {
    accessorKey: 'size',
    header: 'Size',
    cell: ({ row }) => formatFileSize(row.original.size),
  },
  {
    accessorKey: 'createdAt',
    header: 'Uploaded',
    cell: ({ row }) => formatDate(row.original.createdAt),
  },
];

export default function MediaPage() {
  const [search, setSearch] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const queryClient = getQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.media.list({ q: search }),
    queryFn: async () => {
      const res = await mediaApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as MediaRow[];
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        const presign = await mediaApi.presign({ filename: file.name, contentType: file.type, size: file.size });
        const { uploadUrl, publicUrl, key } = presign.data as { uploadUrl: string; publicUrl: string; key: string };
        await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
        await mediaApi.commit({ key, publicUrl, filename: file.name, contentType: file.type, size: file.size });
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.media.list({ q: search }) });
    },
  });

  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const renameMutation = useMutation({
    mutationFn: async () => {
      if (!renameId) return;
      await mediaApi.rename(renameId, renameValue.trim());
    },
    onSuccess: async () => {
      setRenameId(null);
      setRenameValue('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.media.list({ q: search }) });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await mediaApi.delete(id);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.media.list({ q: search }) });
    },
  });

  const columnsWithActions = useMemo<ColumnDef<MediaRow>[]>(() => {
    return [
      ...columns,
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setRenameId(row.original.id);
                setRenameValue(row.original.filename);
              }}
            >
              Rename
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => deleteMutation.mutate(row.original.id)}
              disabled={deleteMutation.isPending}
            >
              Delete
            </Button>
          </div>
        ),
      },
    ];
  }, [deleteMutation]);

  return (
    <>
      <PageHeader title="Media Library" description="Manage uploaded images and files" />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-lg">Upload</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (!files.length) return;
              uploadMutation.mutate(files);
              e.target.value = '';
            }}
          />
          <div className="flex items-center gap-2">
            <Button onClick={() => fileInputRef.current?.click()} disabled={uploadMutation.isPending}>
              {uploadMutation.isPending ? 'Uploading…' : 'Select files'}
            </Button>
            <p className="text-sm text-muted-foreground">
              Images and MP4 only. Max 10MB each.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search media..." />
      </div>

      {renameId ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-lg">Rename asset</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} />
            <div className="flex gap-2">
              <Button
                onClick={() => renameMutation.mutate()}
                disabled={!renameValue.trim() || renameMutation.isPending}
              >
                Save
              </Button>
              <Button variant="outline" onClick={() => { setRenameId(null); setRenameValue(''); }}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columnsWithActions} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
