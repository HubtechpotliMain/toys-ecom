'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import Image from 'next/image';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { mediaApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';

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

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.media.list({ q: search }),
    queryFn: async () => {
      const res = await mediaApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as MediaRow[];
    },
  });

  return (
    <>
      <PageHeader title="Media Library" description="Manage uploaded images and files" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search media..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
