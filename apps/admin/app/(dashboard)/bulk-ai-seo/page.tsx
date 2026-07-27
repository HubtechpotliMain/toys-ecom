'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { Textarea } from '@repo/ui/textarea';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { aiApi, plmApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';

interface PlmProductRow {
  id: string;
  name: string;
  slug: string;
  status: string;
}

type GenerateResult = {
  productId: string;
  ok: boolean;
  message: string;
};

function parseProductIds(raw: string): string[] {
  return [...new Set(raw.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean))];
}

export default function BulkAiSeoPage() {
  const [productIdsRaw, setProductIdsRaw] = useState('');
  const [searchQ, setSearchQ] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [results, setResults] = useState<GenerateResult[]>([]);

  const productIds = useMemo(() => parseProductIds(productIdsRaw), [productIdsRaw]);
  const idsToGenerate = productIds.length > 0 ? productIds : [...selectedIds];

  const { data: searchResults, isFetching: searchLoading } = useQuery({
    queryKey: queryKeys.plm.search({ q: searchQ }),
    queryFn: async () => {
      const res = await plmApi.search({ q: searchQ || undefined, limit: 20 });
      const payload = res.data as PlmProductRow[] | { data: PlmProductRow[] } | undefined;
      if (Array.isArray(payload)) return payload;
      if (payload && Array.isArray(payload.data)) return payload.data;
      return [];
    },
    enabled: searchQ.trim().length >= 2,
  });

  const generateMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const out: GenerateResult[] = [];
      for (const productId of ids) {
        try {
          await aiApi.seoProductMeta({
            productId,
            fields: ['meta_title', 'meta_description'],
          });
          out.push({ productId, ok: true, message: 'Draft generated — pending human approval' });
        } catch (err) {
          try {
            await aiApi.generateSeo({ productId, fields: ['meta_title', 'meta_description'] });
            out.push({ productId, ok: true, message: 'Draft generated — pending human approval' });
          } catch (fallbackErr) {
            out.push({
              productId,
              ok: false,
              message: getQueryErrorMessage(fallbackErr ?? err),
            });
          }
        }
      }
      return out;
    },
    onSuccess: (out) => {
      setResults(out);
      const ok = out.filter((r) => r.ok).length;
      const failed = out.length - ok;
      if (failed === 0) {
        setToast({ type: 'success', message: `Generated AI SEO drafts for ${ok} product(s). Review in AI content approval.` });
      } else if (ok === 0) {
        setToast({ type: 'error', message: `All ${failed} generation(s) failed.` });
      } else {
        setToast({
          type: 'error',
          message: `${ok} succeeded, ${failed} failed. Check results below.`,
        });
      }
    },
    onError: (err) => setToast({ type: 'error', message: getQueryErrorMessage(err) }),
  });

  function toggleProduct(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function addSelectedToTextarea() {
    const merged = [...new Set([...productIds, ...selectedIds])];
    setProductIdsRaw(merged.join('\n'));
  }

  return (
    <>
      <PageHeader
        title="Bulk AI SEO"
        description="Generate SEO meta drafts for multiple products. All output requires human approval before publishing."
      />

      {toast ? (
        <div
          className={`mb-4 rounded-lg border px-4 py-3 text-sm ${
            toast.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-900 dark:border-green-900 dark:bg-green-950 dark:text-green-100'
              : 'border-destructive/30 bg-destructive/10 text-destructive'
          }`}
          role="status"
        >
          {toast.message}
          <button type="button" className="ml-3 underline" onClick={() => setToast(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <Card className="mb-6 border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40">
        <CardContent className="pt-6 text-sm text-muted-foreground">
          AI-generated titles and descriptions are saved as drafts. A human must approve each draft in{' '}
          <Link href="/ai" className="font-medium text-primary hover:underline">
            AI Platform
          </Link>{' '}
          before they appear on the storefront.
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Product IDs</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Textarea
              value={productIdsRaw}
              onChange={(e) => setProductIdsRaw(e.target.value)}
              placeholder="One product UUID per line (or comma-separated)"
              rows={8}
            />
            <p className="text-xs text-muted-foreground">
              {productIds.length} ID(s) parsed from textarea
              {selectedIds.size > 0 && productIds.length === 0
                ? ` · ${selectedIds.size} selected from search`
                : null}
            </p>
            <Button
              onClick={() => generateMutation.mutate(idsToGenerate)}
              disabled={generateMutation.isPending || idsToGenerate.length === 0}
            >
              {generateMutation.isPending
                ? `Generating… (${results.length}/${idsToGenerate.length})`
                : 'Generate AI SEO drafts'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Search & select products</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search by name or slug (min 2 chars)…"
            />
            {searchLoading ? (
              <p className="text-sm text-muted-foreground">Searching…</p>
            ) : searchQ.trim().length >= 2 && !searchResults?.length ? (
              <p className="text-sm text-muted-foreground">No products found.</p>
            ) : (
              <ul className="max-h-64 divide-y overflow-y-auto rounded-md border">
                {(searchResults ?? []).map((p) => (
                  <li key={p.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-muted/50">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(p.id)}
                        onChange={() => toggleProduct(p.id)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{p.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{p.slug}</span>
                      </span>
                      <Badge variant="secondary">{p.status}</Badge>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={selectedIds.size === 0}
                onClick={addSelectedToTextarea}
              >
                Copy selected to textarea
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}>
                Clear selection
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {results.length > 0 ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-base">Generation results</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {results.map((r) => (
                <li key={r.productId} className="flex items-start justify-between gap-4 py-2.5">
                  <code className="text-xs">{r.productId}</code>
                  <span className={r.ok ? 'text-sm text-green-700 dark:text-green-400' : 'text-sm text-destructive'}>
                    {r.message}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
