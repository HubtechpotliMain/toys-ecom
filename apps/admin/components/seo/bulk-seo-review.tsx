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
import type { SeoDraftPage } from './bulk-seo-types';

const FIELD_LABEL = { meta_title: 'Meta title', meta_description: 'Meta description' } as const;
const FIELD_RANGE = { meta_title: [30, 65], meta_description: [70, 165] } as const;

function lengthWarning(field: keyof typeof FIELD_RANGE, text: string): string | null {
  const [min, max] = FIELD_RANGE[field];
  if (text.length < min) return `short (${text.length})`;
  if (text.length > max) return `long (${text.length})`;
  return null;
}

export function BulkSeoReview() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');

  useEffect(() => {
    const t = setTimeout(() => { setQ(search); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const params = { q: q || undefined, page, limit: 25 };
  const drafts = useQuery({
    queryKey: queryKeys.seo.bulkDrafts(params),
    queryFn: async () => (await aiApi.seoDrafts(params)).data as SeoDraftPage,
    placeholderData: (prev) => prev,
  });

  const items = drafts.data?.items ?? [];
  const ids = items.map((d) => d.id);
  const allSelected = ids.length > 0 && ids.every((id) => selected.has(id));

  const review = useMutation({
    mutationFn: async ({ action, list, content, reason }: { action: 'approve' | 'reject'; list: string[]; content?: string; reason?: string }) =>
      ((action === 'approve'
        ? content !== undefined && list.length === 1
          ? await aiApi.approveSeoDraft(list[0]!, content)
          : await aiApi.approveSeoDrafts(list)
        : await aiApi.rejectSeoDrafts(list, reason)
      ).data as {
        action: string; requested: number; succeeded: number; failed: Array<{ id: string; error?: string }>;
      }),
    onSuccess: (raw) => {
      const out = (raw && 'succeeded' in raw ? raw : { action: 'approve', requested: 1, succeeded: 1, failed: [] }) as {
        action: string; requested: number; succeeded: number; failed: Array<{ id: string; error?: string }>;
      };
      setEditingId(null);
      setSelected(new Set());
      setNotice({
        type: out.failed.length ? 'error' : 'ok',
        text:
          out.action === 'approve'
            ? `${out.succeeded} draft(s) approved and now live on the storefront.`
            : `${out.succeeded} draft(s) rejected.`,
      });
      if (out.failed.length) {
        setNotice({ type: 'error', text: `${out.succeeded} done, ${out.failed.length} failed: ${out.failed[0]?.error ?? 'unknown error'}` });
      }
      void qc.invalidateQueries({ queryKey: ['seo', 'bulk-drafts'] });
      void qc.invalidateQueries({ queryKey: ['seo', 'bulk-catalog'] });
    },
    onError: (err) => setNotice({ type: 'error', text: getQueryErrorMessage(err) }),
  });

  function run(action: 'approve' | 'reject', list: string[], content?: string) {
    if (!list.length) return;
    if (action === 'reject') {
      const typed = window.prompt(`Reject ${list.length} draft(s)? Optional reason (kept in the audit log):`, '');
      if (typed === null) return;
      review.mutate({ action, list, reason: typed.trim() || undefined });
      return;
    }
    const msg =
      action === 'approve'
        ? `Approve ${list.length} draft(s)?\n\nThe new text replaces the current meta title/description and goes live on the storefront immediately.`
        : `Reject ${list.length} draft(s)? They will be discarded.`;
    if (window.confirm(msg)) review.mutate({ action, list, content });
  }

  return (
    <div className="grid gap-4">
      <Card className="border-amber-200 bg-amber-50">
        <CardContent className="pt-6 text-sm text-amber-950">
          <strong>This is where AI drafts are approved.</strong> Each row shows what is live now beside what the AI proposes.
          Approving replaces the live text; rejecting discards the draft. Only the newest draft per product and field is shown.
        </CardContent>
      </Card>

      {notice && (
        <div role="status" className={cn('rounded-lg border px-4 py-3 text-sm', notice.type === 'ok' ? 'border-green-200 bg-green-50 text-green-900' : 'border-destructive/30 bg-destructive/10 text-destructive')}>
          {notice.text}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input aria-label="Search drafts" placeholder="Search product…" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={!selected.size || review.isPending} onClick={() => run('reject', [...selected])}>
            Reject selected ({selected.size})
          </Button>
          <Button size="sm" disabled={!selected.size || review.isPending} onClick={() => run('approve', [...selected])}>
            Approve selected ({selected.size})
          </Button>
          <Button size="sm" variant="secondary" disabled={!ids.length || review.isPending} onClick={() => run('approve', ids)}>
            Approve all {ids.length} on this page
          </Button>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">{drafts.data ? `${drafts.data.total} draft(s) waiting` : 'Loading…'}</p>

      {drafts.isError ? (
        <ErrorState error={drafts.error} onRetry={() => drafts.refetch()} />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="w-10 px-3 py-2">
                  <input
                    type="checkbox"
                    aria-label="Select all drafts on this page"
                    checked={allSelected}
                    onChange={() => setSelected(allSelected ? new Set() : new Set(ids))}
                  />
                </th>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2">Live now</th>
                <th className="px-3 py-2">AI proposal</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y align-top">
              {items.map((d) => {
                const warn = lengthWarning(d.field, d.proposed);
                return (
                  <tr key={d.id} className={cn(selected.has(d.id) && 'bg-primary/5')}>
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Select draft for ${d.productName}`}
                        checked={selected.has(d.id)}
                        onChange={() =>
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (next.has(d.id)) next.delete(d.id);
                            else next.add(d.id);
                            return next;
                          })
                        }
                      />
                    </td>
                    <td className="max-w-[240px] px-3 py-3">
                      <Link href={`/products/${d.productId}`} className="line-clamp-2 font-medium hover:underline">{d.productName}</Link>
                      <p className="text-xs text-muted-foreground">{FIELD_LABEL[d.field]}{d.productStatus !== 'published' ? ` · ${d.productStatus}` : ''}</p>
                    </td>
                    <td className="max-w-[300px] px-3 py-3 text-muted-foreground">
                      {d.current ? d.current : <em>Empty</em>}
                    </td>
                    <td className="max-w-[320px] px-3 py-3">
                      {d.productChangedAfterDraft && (
                        <p className="mb-1 rounded bg-yellow-100 px-2 py-0.5 text-xs text-yellow-900">
                          Product was edited after this draft was generated: compare with “Live now” before approving.
                        </p>
                      )}
                      {editingId === d.id ? (
                        <>
                          <textarea
                            aria-label={`Edit ${FIELD_LABEL[d.field]} for ${d.productName}`}
                            className="w-full rounded-md border border-input bg-background p-2 text-sm"
                            rows={d.field === 'meta_title' ? 2 : 4}
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                          />
                          <p className={cn('text-xs', lengthWarning(d.field, editText.trim()) ? 'text-yellow-700' : 'text-muted-foreground')}>
                            {editText.trim().length} chars{lengthWarning(d.field, editText.trim()) ? ` · ${lengthWarning(d.field, editText.trim())}` : ''}
                          </p>
                        </>
                      ) : (
                        <p>{d.proposed}</p>
                      )}
                      {editingId !== d.id && (
                        <p className={cn('mt-1 text-xs', warn ? 'text-yellow-700' : 'text-muted-foreground')}>
                          {d.proposed.length} chars{warn ? ` · ${warn}` : ''}{d.model ? ` · ${d.model}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {editingId === d.id ? (
                        <div className="flex gap-2">
                          <Button size="sm" disabled={review.isPending || !editText.trim()} onClick={() => run('approve', [d.id], editText.trim())}>
                            Save &amp; approve
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>Cancel</Button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" disabled={review.isPending} onClick={() => run('approve', [d.id])}>Approve</Button>
                          <Button size="sm" variant="secondary" disabled={review.isPending} onClick={() => { setEditingId(d.id); setEditText(d.proposed); }}>Edit</Button>
                          <Button size="sm" variant="outline" disabled={review.isPending} onClick={() => run('reject', [d.id])}>Reject</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!items.length && !drafts.isFetching && (
                <tr><td colSpan={5} className="px-3 py-10 text-center text-muted-foreground">No drafts waiting for review.</td></tr>
              )}
            </tbody>
          </table>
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
