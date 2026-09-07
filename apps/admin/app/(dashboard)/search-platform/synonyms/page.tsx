'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { PageHeader } from '@/components/page-header';
import { getQueryErrorMessage } from '@/lib/api-client';
import { searchPlatformApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function SearchPlatformSynonymsPage() {
  const [term, setTerm] = useState('');
  const [synonyms, setSynonyms] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const qc = useQueryClient();

  const { data: rows, isLoading, refetch } = useQuery({
    queryKey: queryKeys.searchPlatform.synonyms,
    queryFn: async () => {
      const res = await searchPlatformApi.listSynonyms();
      return (res.data ?? []) as Array<{ id: string; term: string; synonyms: string[] }>;
    },
  });

  const save = useMutation({
    mutationFn: () =>
      searchPlatformApi.upsertSynonym({
        term,
        synonyms: synonyms.split(',').map((s) => s.trim()).filter(Boolean),
      }),
    onSuccess: () => {
      setTerm('');
      setSynonyms('');
      setToast({ type: 'success', message: 'Synonym group saved.' });
      void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.synonyms });
    },
    onError: (err) => setToast({ type: 'error', message: getQueryErrorMessage(err) }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => searchPlatformApi.deleteSynonym(id),
    onSuccess: () => {
      setToast({ type: 'success', message: 'Synonym deleted.' });
      void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.synonyms });
    },
    onError: (err) => setToast({ type: 'error', message: getQueryErrorMessage(err) }),
  });

  return (
    <>
      <PageHeader
        title="Search Synonyms"
        description="Map equivalent terms so Meilisearch returns consistent results (e.g. toy ↔ plaything)"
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

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Add synonym group</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Primary term (e.g. lego)" />
            <Input
              value={synonyms}
              onChange={(e) => setSynonyms(e.target.value)}
              placeholder="Synonyms, comma-separated"
            />
            <Button onClick={() => save.mutate()} disabled={save.isPending || !term.trim()}>
              {save.isPending ? 'Saving…' : 'Save synonym'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Active synonyms</CardTitle>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Refresh
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-32 animate-pulse rounded-lg bg-muted" />
            ) : !rows?.length ? (
              <p className="text-sm text-muted-foreground">No synonyms configured.</p>
            ) : (
              <div className="divide-y">
                {rows.map((row) => (
                  <div key={row.id} className="flex items-start justify-between gap-4 py-2.5">
                    <div>
                      <p className="text-sm font-medium">{row.term}</p>
                      <p className="text-xs text-muted-foreground">
                        {(Array.isArray(row.synonyms) ? row.synonyms : []).join(', ')}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(row.id)}
                    >
                      Delete
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
