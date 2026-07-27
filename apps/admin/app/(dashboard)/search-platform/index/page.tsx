'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge } from '@repo/ui/badge';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { getQueryErrorMessage } from '@/lib/api-client';
import { searchPlatformApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useState } from 'react';

const INDEX_NAMES = ['products', 'categories', 'brands', 'collections', 'blogs'];

export default function SearchPlatformIndexPage() {
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const qc = useQueryClient();

  const { data: indexes, isLoading, refetch } = useQuery({
    queryKey: queryKeys.searchPlatform.indexStatus,
    queryFn: async () => {
      const res = await searchPlatformApi.getIndexStatus();
      return (res.data ?? []) as Array<{ indexName: string; numberOfDocuments: number; isIndexing: boolean }>;
    },
  });

  const { data: jobs } = useQuery({
    queryKey: queryKeys.searchPlatform.jobs,
    queryFn: async () => {
      const res = await searchPlatformApi.listJobs();
      return (res.data ?? []) as Array<{
        id: string;
        indexName: string;
        status: string;
        documentsCount: number;
        createdAt: string;
        errorMessage?: string;
      }>;
    },
  });

  const reindexAll = useMutation({
    mutationFn: () => searchPlatformApi.reindexAll(),
    onSuccess: () => {
      setToast({ type: 'success', message: 'Full reindex queued.' });
      void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.indexStatus });
      void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.jobs });
    },
    onError: (err) => setToast({ type: 'error', message: getQueryErrorMessage(err) }),
  });

  const reindexOne = useMutation({
    mutationFn: (name: string) => searchPlatformApi.reindexIndex(name),
    onSuccess: (_, name) => {
      setToast({ type: 'success', message: `Reindex queued for ${name}.` });
      void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.indexStatus });
      void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.jobs });
    },
    onError: (err) => setToast({ type: 'error', message: getQueryErrorMessage(err) }),
  });

  const displayIndexes =
    indexes ??
    INDEX_NAMES.map((n) => ({ indexName: n, numberOfDocuments: 0, isIndexing: false }));

  return (
    <>
      <PageHeader
        title="Search Index"
        description="Meilisearch index health, document counts, and reindex controls"
      />

      {toast ? (
        <div
          className={`mb-4 rounded-lg border px-4 py-3 text-sm ${
            toast.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-900 dark:border-green-900 dark:bg-green-950 dark:text-green-100'
              : 'border-destructive/30 bg-destructive/10 text-destructive'
          }`}
        >
          {toast.message}
          <button type="button" className="ml-3 underline" onClick={() => setToast(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="mb-6 flex flex-wrap gap-2">
        <Button onClick={() => reindexAll.mutate()} disabled={reindexAll.isPending}>
          {reindexAll.isPending ? 'Reindexing…' : 'Reindex all indexes'}
        </Button>
        <Button variant="outline" onClick={() => refetch()}>
          Refresh status
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-32 animate-pulse rounded-lg bg-muted" />
            ))
          : displayIndexes.map((idx) => (
              <Card key={idx.indexName}>
                <CardHeader>
                  <CardTitle className="text-base capitalize">{idx.indexName}</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3">
                  <p className="text-2xl font-bold tabular-nums">
                    {idx.numberOfDocuments.toLocaleString()}
                  </p>
                  <p className="text-xs text-muted-foreground">documents indexed</p>
                  {idx.isIndexing ? <Badge variant="outline">Indexing…</Badge> : null}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => reindexOne.mutate(idx.indexName)}
                    disabled={reindexOne.isPending}
                  >
                    Reindex
                  </Button>
                </CardContent>
              </Card>
            ))}
      </div>

      {!!jobs?.length ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-base">Recent index jobs</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y">
              {jobs.slice(0, 10).map((job) => (
                <div key={job.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-sm font-medium capitalize">{job.indexName}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(job.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{job.documentsCount} docs</span>
                    <Badge
                      variant={
                        job.status === 'completed'
                          ? 'default'
                          : job.status === 'failed'
                            ? 'destructive'
                            : 'outline'
                      }
                    >
                      {job.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
