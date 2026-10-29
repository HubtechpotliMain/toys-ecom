'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { ErrorState } from '@/components/error-state';
import { aiApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@repo/ui/utils';
import { AiStatusBadge } from './ai-status-badge';
import {
  BULK_BATCH_SIZE,
  DEFAULT_FILTERS,
  MAX_PRODUCTS_PER_RUN,
  SEO_FILTER_OPTIONS,
  SORT_OPTIONS,
  type BulkMode,
  type BulkPlan,
  type FieldState,
  type GenerationState,
  type SeoCatalogPage,
  type SeoFilters,
} from './bulk-seo-types';

const SELECT_CLASS =
  'h-9 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const STATE_STYLE: Record<FieldState, string> = {
  ok: 'bg-green-100 text-green-800',
  too_short: 'bg-yellow-100 text-yellow-800',
  too_long: 'bg-yellow-100 text-yellow-800',
  missing: 'bg-red-100 text-red-800',
};
const STATE_LABEL: Record<FieldState, string> = {
  ok: 'OK',
  too_short: 'Short',
  too_long: 'Long',
  missing: 'Missing',
};

function formatDate(value: string | null): string {
  if (!value) return 'Never';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? 'Unknown' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function StateBadge({ state, length }: { state: FieldState; length: number }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', STATE_STYLE[state])}>
      {STATE_LABEL[state]}
      {state !== 'missing' && <span className="tabular-nums opacity-70">{length}</span>}
    </span>
  );
}

interface JobProgress {
  id: string;
  total: number;
  processed: number;
  failed: number;
  status: string;
}
const TERMINAL = ['completed', 'failed', 'cancelled', 'dead_letter'];

export function BulkSeoProducts({ onOpenReview }: { onOpenReview: () => void }) {
  const qc = useQueryClient();
  const [filters, setFilters] = useState<SeoFilters>(DEFAULT_FILTERS);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectingAll, setSelectingAll] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [jobs, setJobs] = useState<JobProgress[]>([]);
  const [starting, setStarting] = useState(false);
  /** Products we just queued in THIS browser: show 'Generating' instantly, before the server round-trip. */
  const [localGenerating, setLocalGenerating] = useState<Set<string>>(new Set());
  const finishedRef = useRef(false);
  /** Why products failed, grouped (read from the finished jobs so the operator is never left guessing). */
  const [failureReasons, setFailureReasons] = useState<Array<{ reason: string; count: number }>>([]);

  // Debounce typing so each keystroke doesn't hit the API.
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === search ? f : { ...f, q: search }));
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const params = useMemo(
    () => ({
      ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '')),
      page,
      limit: 25,
    }),
    [filters, page],
  );

  const facets = useQuery({
    queryKey: queryKeys.seo.bulkCatalog({ facets: true, productStatus: filters.productStatus }),
    queryFn: async () =>
      (await aiApi.seoCatalog({ facets: 1, limit: 1, productStatus: filters.productStatus })).data as SeoCatalogPage,
    staleTime: 60_000,
    // Keep the headline counts moving while anything is generating (also after a page refresh).
    refetchInterval: (q) => ((q.state.data?.facets?.generating ?? 0) > 0 ? 5000 : false),
  });

  const list = useQuery({
    queryKey: queryKeys.seo.bulkCatalog(params),
    queryFn: async () => (await aiApi.seoCatalog(params)).data as SeoCatalogPage,
    placeholderData: (prev) => prev,
    // Poll while any visible product is generating, so badges flip to "Draft ready" on their own.
    refetchInterval: (q) => (q.state.data?.items.some((p) => p.generationState === 'generating') ? 4000 : false),
  });

  const items = list.data?.items ?? [];
  const stateOf = (p: { id: string; generationState: GenerationState }): GenerationState =>
    localGenerating.has(p.id) && p.generationState !== 'draft_ready' ? 'generating' : p.generationState;  const total = list.data?.total ?? 0;
  const pageIds = items.map((p) => p.id);
  const allOnPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  function update(patch: Partial<SeoFilters>) {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
    setSelected(new Set());
  }

  function togglePage() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) pageIds.forEach((id) => next.delete(id));
      else pageIds.forEach((id) => next.add(id));
      return next;
    });
  }

  async function selectAllMatching() {
    setSelectingAll(true);
    try {
      const { ids, truncated, cap } = (await aiApi.seoCatalogIds(
        Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '')),
      )).data as { ids: string[]; truncated: boolean; cap: number };
      setSelected(new Set(ids));
      setNotice(
        truncated
          ? { type: 'ok', text: `Selected the first ${cap} matching products (the most you can pick at once).` }
          : null,
      );
    } catch (err) {
      setNotice({ type: 'error', text: getQueryErrorMessage(err) });
    } finally {
      setSelectingAll(false);
    }
  }

  // Poll running jobs until every one reaches a terminal state.
  useEffect(() => {
    const running = jobs.filter((j) => !TERMINAL.includes(j.status));
    if (!running.length) {
      if (jobs.length && !finishedRef.current) {
        finishedRef.current = true;
        setLocalGenerating(new Set());
        const ok = jobs.reduce((n, j) => n + j.processed, 0);
        const bad = jobs.reduce((n, j) => n + j.failed, 0);
        setNotice({
          type: bad && !ok ? 'error' : 'ok',
          text: `Done: ${ok} product(s) have new AI drafts${bad ? `, ${bad} failed` : ''}. Drafts are not live until you approve them.`,
        });
        void qc.invalidateQueries({ queryKey: ['seo', 'bulk-catalog'] });
        void qc.invalidateQueries({ queryKey: ['seo', 'bulk-drafts'] });
        if (bad > 0) {
          void (async () => {
            const tally = new Map<string, number>();
            for (const j of jobs) {
              try {
                const row = (await aiApi.job(j.id)).data as {
                  result?: { outputs?: Array<{ ok: boolean; error?: string }> };
                } | null;
                for (const o of row?.result?.outputs ?? []) {
                  if (o.ok) continue;
                  const key = (o.error ?? 'Unknown error').replace(/\s+/g, ' ').slice(0, 400);
                  tally.set(key, (tally.get(key) ?? 0) + 1);
                }
              } catch {
                /* the summary above still stands */
              }
            }
            setFailureReasons([...tally.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count));
          })();
        } else {
          setFailureReasons([]);
        }
      }
      return;
    }
    finishedRef.current = false;
    const timer = setInterval(async () => {
      const next = await Promise.all(
        jobs.map(async (j) => {
          if (TERMINAL.includes(j.status)) return j;
          try {
            const row = (await aiApi.job(j.id)).data as {
              status?: string; processedItems?: number; failedItems?: number; error?: string | null;
            } | null;
            return {
              ...j,
              status: row?.status ?? j.status,
              processed: row?.processedItems ?? j.processed,
              failed: row?.failedItems ?? j.failed,
            };
          } catch {
            return j;
          }
        }),
      );
      setJobs(next);
    }, 3000);
    return () => clearInterval(timer);
  }, [jobs, qc]);

  const [plan, setPlan] = useState<BulkPlan | null>(null);
  const [mode, setMode] = useState<BulkMode>('only_missing');
  const [planning, setPlanning] = useState(false);

  async function openPlan(nextMode: BulkMode = mode) {
    const ids = [...selected];
    if (!ids.length) return;
    if (ids.length > MAX_PRODUCTS_PER_RUN) {
      setNotice({ type: 'error', text: `Select at most ${MAX_PRODUCTS_PER_RUN} products per run.` });
      return;
    }
    setPlanning(true);
    setNotice(null);
    try {
      setMode(nextMode);
      setPlan((await aiApi.seoBulkPlan(ids, nextMode)).data as BulkPlan);
    } catch (err) {
      setNotice({ type: 'error', text: getQueryErrorMessage(err) });
    } finally {
      setPlanning(false);
    }
  }

  async function confirmGenerate() {
    if (!plan?.eligible.length) return;
    setStarting(true);
    finishedRef.current = false;
    setFailureReasons([]);
    try {
      // The server re-plans, so a stale preview cannot sneak ineligible products in.
      const out = (await aiApi.seoBulkGenerate([...selected], mode)).data as BulkPlan;
      const ids = out.jobIds ?? [];
      setJobs(
        ids.map((id, i) => ({
          id,
          total: Math.min(BULK_BATCH_SIZE, (out.queued ?? 0) - i * BULK_BATCH_SIZE),
          processed: 0,
          failed: 0,
          status: 'pending',
        })),
      );
      setLocalGenerating(new Set(out.eligible ?? []));
      void qc.invalidateQueries({ queryKey: ['seo', 'bulk-catalog'] });
      setPlan(null);
      setSelected(new Set());
      if (!ids.length) setNotice({ type: 'error', text: 'Nothing was queued: every selected product was skipped.' });
    } catch (err) {
      setNotice({ type: 'error', text: getQueryErrorMessage(err) });
    } finally {
      setStarting(false);
    }
  }

  const summary = facets.data?.facets?.summary;
  const generatingNow = Math.max(facets.data?.facets?.generating ?? 0, localGenerating.size);
  const jobTotal = jobs.reduce((n, j) => n + j.total, 0);
  const jobDone = jobs.reduce((n, j) => n + j.processed + j.failed, 0);
  const running = jobs.some((j) => !TERMINAL.includes(j.status));

  return (
    <div className="grid gap-4">
      {summary && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
          {[
            { label: 'Products', value: summary.total, filter: 'all' },
            { label: 'Never generated', value: summary.neverGenerated, filter: 'never_generated' },
            { label: 'Missing title/description', value: summary.missing, filter: 'missing' },
            { label: 'Drafts to review', value: summary.draftPending, filter: 'draft_pending' },
            ...(generatingNow > 0 ? [{ label: 'Generating now', value: generatingNow, filter: 'generating' }] : []),
          ].map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => update({ seo: s.filter })}
              className={cn(
                'rounded-lg border p-3 text-left transition-colors hover:bg-muted/50',
                filters.seo === s.filter && 'border-primary bg-primary/5',
              )}
            >
              <p className="text-2xl font-bold tabular-nums">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </button>
          ))}
        </div>
      )}

      <Card>
        <CardContent className="grid gap-3 pt-6 md:grid-cols-3 xl:grid-cols-6">
          <Input
            aria-label="Search products"
            placeholder="Search name or slug…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="xl:col-span-2"
          />
          <select aria-label="Category" className={SELECT_CLASS} value={filters.categoryId} onChange={(e) => update({ categoryId: e.target.value })}>
            <option value="">All categories</option>
            {facets.data?.facets?.categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.count})</option>
            ))}
          </select>
          <select aria-label="Brand" className={SELECT_CLASS} value={filters.brandId} onChange={(e) => update({ brandId: e.target.value })}>
            <option value="">All brands</option>
            {facets.data?.facets?.brands.map((b) => (
              <option key={b.id} value={b.id}>{b.name} ({b.count})</option>
            ))}
          </select>
          <select aria-label="SEO status" className={SELECT_CLASS} value={filters.seo} onChange={(e) => update({ seo: e.target.value })}>
            {SEO_FILTER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select aria-label="Sort" className={SELECT_CLASS} value={filters.sort} onChange={(e) => update({ sort: e.target.value })}>
            {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select aria-label="Product status" className={SELECT_CLASS} value={filters.productStatus} onChange={(e) => update({ productStatus: e.target.value })}>
            <option value="published">Published only</option>
            <option value="draft">Unpublished (draft)</option>
            <option value="all">All statuses</option>
          </select>
        </CardContent>
      </Card>

      {notice && (
        <div
          role="status"
          className={cn(
            'rounded-lg border px-4 py-3 text-sm',
            notice.type === 'ok' ? 'border-green-200 bg-green-50 text-green-900' : 'border-destructive/30 bg-destructive/10 text-destructive',
          )}
        >
          {notice.text}
          {notice.type === 'ok' && !running && jobs.length > 0 && (
            <button type="button" className="ml-3 font-medium underline" onClick={onOpenReview}>
              Review drafts →
            </button>
          )}
        </div>
      )}

      {generatingNow > 0 && (
        <div role="status" className="flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          <span>
            <strong>{generatingNow}</strong> product(s) are being written by the AI right now. This page updates by itself:
            rows turn to <em>Draft ready</em> when finished. You can leave and come back.
          </span>
        </div>
      )}

      {failureReasons.length > 0 && (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <p className="font-medium text-destructive">Why products failed</p>
          <ul className="mt-2 space-y-2">
            {failureReasons.map((r) => (
              <li key={r.reason}>
                <span className="font-semibold tabular-nums">{r.count}×</span>{" "}
                <span className="break-words">{r.reason}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            Quota or billing errors cannot be fixed by retrying: fix the provider account, then select the same products and run again.
          </p>
        </div>
      )}

      {jobs.length > 0 && (
        <Card>
          <CardContent className="space-y-2 pt-6 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-medium">
                {running ? 'Generating…' : 'Finished'} {jobDone} of {jobTotal}
              </span>
              <span className="text-xs text-muted-foreground">
                {jobs.length} job(s) · you can leave this page, jobs keep running (see AI → Jobs)
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary transition-all" style={{ width: `${jobTotal ? (jobDone / jobTotal) * 100 : 0}%` }} />
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {list.isFetching && !list.data ? 'Loading…' : `${total} product(s) match`}
          {selected.size > 0 && <span className="ml-2 font-medium text-foreground">· {selected.size} selected</span>}
        </p>
        <div className="flex gap-2">
          {selected.size > 0 && (
            <Button variant="outline" size="sm" onClick={() => setSelected(new Set())}>Clear selection</Button>
          )}
          <Button onClick={() => openPlan()} disabled={selected.size === 0 || starting || planning || running}>
            {planning ? 'Checking…' : `Generate AI SEO for ${selected.size || ''} selected`}
          </Button>
        </div>
      </div>

      {plan && (
        <div role="dialog" aria-label="Confirm AI SEO generation" className="rounded-lg border-2 border-primary/40 bg-background p-4 shadow-sm">
          <h3 className="text-base font-semibold">Confirm generation</h3>
          <div className="mt-2 flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" name="bulk-mode" checked={mode === 'only_missing'} onChange={() => openPlan('only_missing')} />
              Only products missing a title or description
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="bulk-mode" checked={mode === 'all'} onChange={() => openPlan('all')} />
              Regenerate existing SEO too (drafts only: live text does not change until approved)
            </label>
          </div>
          <p className="mt-3 text-sm">
            <strong>{plan.eligible.length}</strong> of {plan.requested} selected product(s) will be sent to the AI provider
            {plan.skipped.length > 0 && <> · <strong>{plan.skipped.length}</strong> skipped</>}.
            Work runs in batches of {BULK_BATCH_SIZE}; the provider bills per request and cost is not estimated here.
          </p>
          {plan.skipped.length > 0 && (
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-muted-foreground">Why were {plan.skipped.length} skipped?</summary>
              <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto pl-4 text-xs">
                {plan.skipped.map((p) => (
                  <li key={p.id}><span className="font-medium">{p.name}</span>: {p.message}</li>
                ))}
              </ul>
            </details>
          )}
          <div className="mt-3 flex gap-2">
            <Button onClick={confirmGenerate} disabled={!plan.eligible.length || starting}>
              {starting ? 'Starting…' : `Generate for ${plan.eligible.length} product(s)`}
            </Button>
            <Button variant="outline" onClick={() => setPlan(null)}>Cancel</Button>
          </div>
        </div>
      )}

      {allOnPageSelected && total > items.length && selected.size < total && (
        <div className="rounded-md border bg-muted/40 px-4 py-2 text-sm">
          All {items.length} products on this page are selected.{' '}
          <button type="button" className="font-medium text-primary underline" onClick={selectAllMatching} disabled={selectingAll}>
            {selectingAll ? 'Selecting…' : `Select all ${total} matching products`}
          </button>
        </div>
      )}

      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="w-10 px-3 py-2">
                  <input type="checkbox" aria-label="Select all on this page" checked={allOnPageSelected} onChange={togglePage} />
                </th>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Meta title</th>
                <th className="px-3 py-2">Meta description</th>
                <th className="px-3 py-2">Last AI run</th>
                <th className="px-3 py-2">AI status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((p) => (
                <tr key={p.id} className={cn('hover:bg-muted/30', selected.has(p.id) && 'bg-primary/5', stateOf(p) === 'generating' && 'bg-blue-50/60')}>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={`Select ${p.name}`}
                      checked={selected.has(p.id)}
                      onChange={() =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (next.has(p.id)) next.delete(p.id);
                          else next.add(p.id);
                          return next;
                        })
                      }
                    />
                  </td>
                  <td className="max-w-[320px] px-3 py-2">
                    <Link href={`/products/${p.id}`} className="line-clamp-2 font-medium hover:underline">{p.name}</Link>
                    <p className="text-xs text-muted-foreground">
                      {p.brand ?? 'No brand'}
                      {p.status !== 'published' && <span className="ml-2 rounded bg-muted px-1.5 py-0.5">{p.status}</span>}
                    </p>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{p.category ?? '—'}</td>
                  <td className="px-3 py-2"><StateBadge state={p.titleState} length={p.titleLength} /></td>
                  <td className="px-3 py-2"><StateBadge state={p.descriptionState} length={p.descriptionLength} /></td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <span className={p.lastGeneratedAt ? '' : 'text-muted-foreground'}>{formatDate(p.lastGeneratedAt)}</span>
                    {p.lastApprovedAt && <p className="text-xs text-muted-foreground">approved {formatDate(p.lastApprovedAt)}</p>}
                  </td>
                  <td className="px-3 py-2">
                    <AiStatusBadge
                      state={stateOf(p)}
                      error={p.generationError}
                      pendingDrafts={p.pendingDrafts}
                      onReview={onOpenReview}
                    />
                  </td>
                </tr>
              ))}
              {!items.length && !list.isFetching && (
                <tr>
                  <td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">
                    No products match these filters.{' '}
                    <button type="button" className="underline" onClick={() => { setSearch(''); update({ ...DEFAULT_FILTERS }); }}>
                      Reset filters
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Page {list.data?.page ?? page} of {list.data?.totalPages ?? 1}</span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <Button variant="outline" size="sm" disabled={page >= (list.data?.totalPages ?? 1)} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </div>
    </div>
  );
}
