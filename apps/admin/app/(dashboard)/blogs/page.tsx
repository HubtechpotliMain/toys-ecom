'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { DataTable } from '@/components/data-table';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { blogsApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';

interface BlogRow {
  id: string;
  title: string;
  slug: string;
  authorName: string | null;
  isPublished: boolean;
  publishedAt: string | null;
  createdAt: string;
}

const columns: ColumnDef<BlogRow>[] = [
  {
    accessorKey: 'title',
    header: 'Title',
    cell: ({ row }) => (
      <Link href={`/blogs/${row.original.id}`} className="font-medium hover:underline">
        {row.original.title}
      </Link>
    ),
  },
  { accessorKey: 'slug', header: 'Slug' },
  {
    accessorKey: 'authorName',
    header: 'Author',
    cell: ({ row }) => row.original.authorName ?? '—',
  },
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
  const [actionError, setActionError] = useState<string | null>(null);
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.blogs.list({ q: search }),
    queryFn: async () => {
      const res = await blogsApi.list({ q: search || undefined, limit: 50 });
      return (res.data ?? []) as BlogRow[];
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => blogsApi.delete(id),
    onSuccess: () => {
      setActionError(null);
      qc.invalidateQueries({ queryKey: queryKeys.blogs.all });
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  return (
    <>
      <PageHeader
        title="Blogs"
        description="Manage blog posts and articles"
        actions={
          <Button asChild>
            <Link href="/blogs/new">New post</Link>
          </Button>
        }
      />
      <div className="mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search blogs..." />
        {actionError ? <p className="mt-2 text-sm text-destructive">{actionError}</p> : null}
      </div>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <DataTable
          columns={[
            ...columns,
            {
              id: 'actions',
              header: '',
              cell: ({ row }) => (
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={`/blogs/${row.original.id}`}>Edit</Link>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (window.confirm(`Delete "${row.original.title}"? This cannot be undone.`)) {
                        deleteMutation.mutate(row.original.id);
                      }
                    }}
                  >
                    Delete
                  </Button>
                </div>
              ),
            },
          ]}
          data={data ?? []}
          loading={isLoading}
        />
      )}
    </>
  );
}
