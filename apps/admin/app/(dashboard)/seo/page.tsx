'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Textarea } from '@repo/ui/textarea';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { seoApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function SeoPage() {
  const [path, setPath] = useState('/');
  const trimmedPath = useMemo(() => (path.trim() ? (path.trim().startsWith('/') ? path.trim() : `/${path.trim()}`) : '/'), [path]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [...queryKeys.seo.config, trimmedPath],
    queryFn: async () => {
      const res = await seoApi.getMetadata(trimmedPath);
      return (res.data ?? null) as Record<string, unknown> | null;
    },
  });

  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');

  const upsert = useMutation({
    mutationFn: async () => {
      return seoApi.upsertMetadata({
        path: trimmedPath,
        metaTitle: metaTitle || null,
        metaDescription: metaDescription || null,
      });
    },
    onSuccess: async () => {
      await refetch();
    },
  });

  const hydrated = useMemo(() => {
    const t = typeof data?.metaTitle === 'string' ? data.metaTitle : '';
    const d = typeof data?.metaDescription === 'string' ? data.metaDescription : '';
    return { t, d };
  }, [data]);

  if (isError) {
    return (
      <>
        <PageHeader title="SEO" description="Manage site-wide SEO settings" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  if (isLoading) {
    return (
      <>
        <PageHeader title="SEO" description="Manage site-wide SEO settings" />
        <div className="animate-pulse h-64 rounded-lg bg-muted" />
      </>
    );
  }

  return (
    <>
      <PageHeader title="SEO" description="Manage site-wide SEO settings" />
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">SEO Metadata</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="text-sm font-medium">Path</label>
                <Input value={path} onChange={(e) => setPath(e.target.value)} placeholder="/products/some-slug" />
              </div>
              <Button variant="outline" onClick={() => refetch()}>
                Load
              </Button>
            </div>

            <div className="grid gap-2">
              <label className="text-sm font-medium">Meta title</label>
              <Input
                value={metaTitle}
                onChange={(e) => setMetaTitle(e.target.value)}
                placeholder={hydrated.t || 'Enter a meta title'}
              />
            </div>

            <div className="grid gap-2">
              <label className="text-sm font-medium">Meta description</label>
              <Textarea
                value={metaDescription}
                onChange={(e) => setMetaDescription(e.target.value)}
                placeholder={hydrated.d || 'Enter a meta description'}
                rows={4}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  setMetaTitle(hydrated.t);
                  setMetaDescription(hydrated.d);
                }}
                variant="ghost"
              >
                Reset to stored values
              </Button>
              <Button onClick={() => upsert.mutate()} disabled={upsert.isPending}>
                {upsert.isPending ? 'Saving…' : 'Save'}
              </Button>
            </div>

            {data ? (
              <details className="rounded-md border p-3">
                <summary className="cursor-pointer text-sm font-medium">Raw record</summary>
                <pre className="mt-2 overflow-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(data, null, 2)}</pre>
              </details>
            ) : (
              <p className="text-sm text-muted-foreground">No metadata found for this path.</p>
            )}
          </div>
        </CardContent>
      </Card>
    </>
  );
}
