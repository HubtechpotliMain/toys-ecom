'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { blogsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';

interface BlogRow {
  id: string;
  title: string;
  slug: string;
  isPublished: boolean;
  publishedAt: string | null;
  createdAt: string;
}

const columns: ColumnDef<BlogRow>[] = [
  { accessorKey: 'title', header: 'Title' },
  { accessorKey: 'slug', header: 'Slug' },
  {
    accessorKey: 'isPublished',
    header: 'Status',
    cell: ({ row }) => (
      <StatusBadge status={row.original.isPublished ? 'active' : 'inactive'} />
    ),
  },
  {
    accessorKey: 'publishedAt',
    header: 'Published',
    cell: ({ row }) =>
      row.original.publishedAt ? formatDate(row.original.publishedAt) : '—',
  },
];

export default function BlogsPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.blogs.list({ q: search }),
    queryFn: async () => {
      const res = await blogsApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as BlogRow[];
    },
  });

  return (
    <>
      <PageHeader title="Blogs" description="Manage blog posts and articles" />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search blogs..." />
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data ?? []} loading={isLoading} />
      )}
    </>
  );
}
