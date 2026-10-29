'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { ErrorState } from '@/components/error-state';
import { aiApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@repo/ui/utils';
import type { SeoDraftField, SeoDraftPage, SeoDraftProduct } from './bulk-seo-types';

const FIELDS = [
  { key: 'title', label: 'Meta title', min: 30, max: 65 },
  { key: 'description', label: 'Meta description', min: 70, max: 165 },
] as const;
type FieldKey = (typeof FIELDS)[number]['key'];

function lengthWarning(field: (typeof FIELDS)[number], text: string): string | null {
  if (text.length < field.min) return `short (${text.length})`;
  if (text.length > field.max) return `long (${text.length})`;
  return null;
}

interface ReviewResult {
  action: string;
  requested: number;
  succeeded: number;
  failed: Array<{ id: string; error?: string }>;
}

function draftIds(p: SeoDraftProduct): string[] {
  return [p.title?.id, p.description?.id].filter((x): x is string => Boolean(x));
}

export function BulkSeoReview() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  /** Selected PRODUCTS; both of a product's drafts are acted on together. */
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => { setQ(search); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const params = { q: q || undefined, page, limit: 25 };
  const drafts = useQuery({
    queryKey: queryKeys.seo.bulkDrafts(params),
    queryFn: async () => (await aiApi.seoDrafts(params)).data as SeoDraftPage,
    placeholderData: (prev) => prev,
    // New drafts from a running job show up on their own.
    refetchInterval: 15_000,
  });

  const items = drafts.data?.items ?? [];
  const allSelected = items.length > 0 && items.every((p) => selected.has(p.productId));

  const review = useMutation({
    mutationFn: async ({ action, ids, content, reason }: { action: 'approve' | 'reject'; ids: string[]; content?: string; reason?: string }) => {
      if (action === 'approve') {
        if (content !== undefined && ids.length === 1) {
          await aiApi.approveSeoDraft(ids[0]!, content);
          return { action, requested: 1, succeeded: 1, failed: [] } as ReviewResult;
        }
        return (await aiApi.approveSeoDrafts(ids)).data as ReviewResult;
      }
      return (await aiApi.rejectSeoDrafts(ids, reason)).data as ReviewResult;
    },
    onSuccess: (out) => {
      setSelected(new Set());
      setEditing(null);
      const verb = out.action === 'approve' ? 'approved and now live on the storefront' : 'rejected';
      setNotice(
        out.failed.length
          ? { type: 'error', text: `${out.succeeded} done, ${out.failed.length} failed: ${out.failed[0]?.error ?? 'unknown error'}` }
          : { type: 'ok', text: `${out.succeeded} draft(s) ${verb}.` },
      );
      void qc.invalidateQueries({ queryKey: ['seo', 'bulk-drafts'] });
      void qc.invalidateQueries({ queryKey: ['seo', 'bulk-catalog'] });
    },
    onError: (err) => setNotice({ type: 'error', text: getQueryErrorMessage(err) }),
  });

  function run(action: 'approve' | 'reject', ids: string[], content?: string) {
    if (!ids.length) return;
    if (action === 'reject') {
      const typed = window.prompt(`Reject ${ids.length} draft(s)? Optional reason (kept in the audit log):`, '');
      if (typed === null) return;
      review.mutate({ action, ids, reason: typed.trim() || undefined });
      return;
    }
    const msg = `Approve ${ids.length} draft(s)?\n\nThe new text replaces the current meta title/description and goes live on the storefront immediately.`;
    if (window.confirm(msg)) review.mutate({ action, ids, content });
  }

  const selectedIds = items.filter((p) => selected.has(p.productId)).flatMap(draftIds);
  const pageIds = items.flatMap(draftIds);

  function FieldBlock({ product, fieldKey }: { product: SeoDraftProduct; fieldKey: FieldKey }) {
    const meta = FIELDS.find((f) => f.key === fieldKey)!;
    const d: SeoDraftField | undefined = product[fieldKey];
    if (!d) {
      return (
        <div className="rounded-md border border-dashed p-2 text-xs text-muted-foreground">
          {meta.label}: no draft (live text stays as is)
        </div>
      );
    }
    const isEditing = editing?.id === d.id;
    const text = isEditing ? editing.text.trim() : d.proposed;
    const warn = lengthWarning(meta, text);
    return (
      <div className="rounded-md border p-2">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{meta.label}</span>
          <div className="flex gap-1">
            {isEditing ? (
              <>
                <Button size="sm" disabled={review.isPending || !text} onClick={() => run('approve', [d.id], text)}>Save &amp; approve</Button>
                <Button size="sm" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              </>
            ) : (
              <>
                <Button size="sm" disabled={review.isPending} onClick={() => run('approve', [d.id])}>Approve</Button>
                <Button size="sm" variant="secondary" disabled={review.isPending} onClick={() => setEditing({ id: d.id, text: d.proposed })}>Edit</Button>
                <Button size="sm" variant="outline" disabled={review.isPending} onClick={() => run('reject', [d.id])}>Reject</Button>
              </>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Live now</p>
        <p className="mb-1 text-sm text-muted-foreground">{d.current ? d.current : <em>Empty</em>}</p>
        <p className="text-xs text-muted-foreground">AI proposal</p>
        {isEditing ? (
          <textarea
            aria-label={`Edit ${meta.label} for ${product.productName}`}
            className="w-full rounded-md border border-input bg-background p-2 text-sm"
            rows={fieldKey === 'title' ? 2 : 4}
            value={editing.text}
            onChange={(e) => setEditing({ id: d.id, text: e.target.value })}
          />
        ) : (
          <p className="text-sm">{d.proposed}</p>
        )}
        <p className={cn('mt-1 text-xs', warn ? 'text-yellow-700' : 'text-muted-foreground')}>
          {text.length} chars{warn ? ` · ${warn}` : ''}{d.model && !isEditing ? ` · ${d.model}` : ''}
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <Card className="border-amber-200 bg-amber-50">
        <CardContent className="pt-6 text-sm text-amber-950">
          <strong>This is where AI drafts are approved.</strong> Each product appears once, with its meta title and meta
          description side by side (they are two separate drafts). Approving replaces the live text; rejecting discards the
          draft. Only the newest draft per field is shown.
        </CardContent>
      </Card>

      {notice && (
        <div role="status" className={cn('rounded-lg border px-4 py-3 text-sm', notice.type === 'ok' ? 'border-green-200 bg-green-50 text-green-900' : 'border-destructive/30 bg-destructive/10 text-destructive')}>
          {notice.text}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input aria-label="Search drafts" placeholder="Search product…" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              aria-label="Select all products on this page"
              checked={allSelected}
              onChange={() => setSelected(allSelected ? new Set() : new Set(items.map((p) => p.productId)))}
            />
            Select page
          </label>
          <Button variant="outline" size="sm" disabled={!selectedIds.length || review.isPending} onClick={() => run('reject', selectedIds)}>
            Reject selected ({selected.size})
          </Button>
          <Button size="sm" disabled={!selectedIds.length || review.isPending} onClick={() => run('approve', selectedIds)}>
            Approve selected ({selected.size})
          </Button>
          <Button size="sm" variant="secondary" disabled={!pageIds.length || review.isPending} onClick={() => run('approve', pageIds)}>
            Approve all {items.length} on this page
          </Button>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">{drafts.data ? `${drafts.data.total} product(s) waiting for review` : 'Loading…'}</p>

      {drafts.isError ? (
        <ErrorState error={drafts.error} onRetry={() => drafts.refetch()} />
      ) : (
        <div className="grid gap-3">
          {items.map((p) => (
            <div key={p.productId} className={cn('rounded-lg border p-3', selected.has(p.productId) && 'border-primary bg-primary/5')}>
              <div className="mb-2 flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1"
                  aria-label={`Select ${p.productName}`}
                  checked={selected.has(p.productId)}
                  onChange={() =>
                    setSelected((prev) => {
                      const next = new Set(prev);
                      if (next.has(p.productId)) next.delete(p.productId);
                      else next.add(p.productId);
                      return next;
                    })
                  }
                />
                <div className="min-w-0 flex-1">
                  <Link href={`/products/${p.productId}`} className="font-medium hover:underline">{p.productName}</Link>
                  {p.productStatus !== 'published' && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs">{p.productStatus}</span>}
                  {p.productChangedAfterDraft && (
                    <p className="mt-1 rounded bg-yellow-100 px-2 py-0.5 text-xs text-yellow-900">
                      Product was edited after this draft was generated: compare with “Live now” before approving.
                    </p>
                  )}
                </div>
              </div>
              <div className="grid gap-2 lg:grid-cols-2">
                <FieldBlock product={p} fieldKey="title" />
                <FieldBlock product={p} fieldKey="description" />
              </div>
            </div>
          ))}
          {!items.length && !drafts.isFetching && (
            <div className="rounded-lg border px-3 py-10 text-center text-muted-foreground">No drafts waiting for review.</div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Page {drafts.data?.page ?? page} of {drafts.data?.totalPages ?? 1}</span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <Button variant="outline" size="sm" disabled={page >= (drafts.data?.totalPages ?? 1)} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </div>
    </div>
  );
}
