'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { ErrorState } from '@/components/error-state';
import { altGalleryApi, type AltReviewFilters, type AltReviewImage } from '@/lib/api/alt-gallery';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { AltReviewCard } from './alt-review-card';

const SELECT_CLASS = 'h-10 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring';

function isTyping(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}

/**
 * Review & approve, grouped by product, 25 per page. Keyboard: J / K next or
 * previous product, A approve the product, E edit its first photo, R reject
 * the photo whose text box was last used.
 */
export function AltReview({ productId }: { productId?: string }) {
  const qc = useQueryClient();
  const [filters, setFilters] = useState<AltReviewFilters>({ page: 1, productId });
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [focused, setFocused] = useState(0);
  const cards = useRef<Array<HTMLElement | null>>([]);
  const lastTile = useRef<AltReviewImage | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => ({ ...f, search: search.trim() || undefined, page: 1 })), 350);
    return () => clearTimeout(t);
  }, [search]);

  const review = useQuery({
    queryKey: queryKeys.ai.altGallery.review(filters as Record<string, unknown>),
    queryFn: () => altGalleryApi.review(filters),
    placeholderData: (prev) => prev,
    refetchInterval: 20_000,
  });
  const products = review.data?.products ?? [];

  const done = (text: string) => {
    setNotice({ type: 'ok', text });
    void qc.invalidateQueries({ queryKey: queryKeys.ai.altGallery.all });
  };
  const fail = (err: unknown) => setNotice({ type: 'error', text: getQueryErrorMessage(err) });

  const approveOne = useMutation({
    mutationFn: ({ img, alt, decorative }: { img: AltReviewImage; alt?: string; decorative: boolean }) => altGalleryApi.approve(img.draftId, { alt, decorative }),
    onSuccess: () => done('Approved. It is live on the website now.'),
    onError: fail,
  });
  const rejectOne = useMutation({
    mutationFn: ({ img, reason }: { img: AltReviewImage; reason?: string }) => altGalleryApi.reject(img.draftId, reason),
    onSuccess: () => done('Rejected. The photo keeps its current alt text.'),
    onError: fail,
  });
  const bulk = useMutation({
    mutationFn: async (job: { kind: 'product'; productId: string } | { kind: 'ids'; ids: string[]; onlyHigh: boolean }) =>
      job.kind === 'product' ? altGalleryApi.approveProduct(job.productId) : altGalleryApi.approveMany(job.ids, job.onlyHigh),
    onSuccess: (r) => done(`${r.approved} approved and live${r.skipped.length ? `, ${r.skipped.length} skipped (${r.skipped[0]?.reason})` : ''}.`),
    onError: fail,
  });
  const busy = approveOne.isPending || rejectOne.isPending || bulk.isPending;

  const actions = {
    busy,
    approve: (img: AltReviewImage, alt: string | undefined, decorative: boolean) => {
      lastTile.current = img;
      approveOne.mutate({ img, alt, decorative });
    },
    reject: (img: AltReviewImage) => {
      lastTile.current = img;
      const reason = window.prompt('Reject this draft? Optional reason (kept for the prompt review):', '');
      if (reason === null) return;
      rejectOne.mutate({ img, reason: reason.trim() || undefined });
    },
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTyping(e.target)) {
        // Remember which photo the reviewer is working on, for R.
        const id = (e.target as HTMLElement).id?.replace(/^alt-/, '');
        lastTile.current = products.flatMap((p) => p.images).find((i) => i.draftId === id) ?? lastTile.current;
        return;
      }
      const key = e.key.toLowerCase();
      const go = (i: number) => {
        const n = Math.max(0, Math.min(products.length - 1, i));
        setFocused(n);
        cards.current[n]?.focus();
        cards.current[n]?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      };
      if (key === 'j') go(focused + 1);
      else if (key === 'k') go(focused - 1);
      else if (key === 'a' && products[focused]) {
        if (window.confirm(`Approve every ready draft for "${products[focused]!.name}"? They go live immediately.`)) bulk.mutate({ kind: 'product', productId: products[focused]!.productId });
      } else if (key === 'e' && products[focused]) {
        e.preventDefault();
        const first = products[focused]!.images[0];
        if (first) document.getElementById(`alt-${first.draftId}`)?.focus();
      } else if (key === 'r') {
        const img = lastTile.current ?? products[focused]?.images[0];
        if (img) actions.reject(img);
      } else return;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const t = review.data?.totals;
  const highIds = review.data?.pageHighConfidenceDraftIds ?? [];
  const pageReadyIds = products.flatMap((p) => p.images.filter((i) => i.status === 'draft').map((i) => i.draftId));

  return (
    <div className="space-y-4">
      <p className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm font-medium text-blue-900">Nothing goes live until you approve it. Approving writes the alt text to the website straight away.</p>

      <div className="flex flex-wrap items-center gap-3">
        <Input aria-label="Search drafts" placeholder="Search product or alt text…" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
        <select aria-label="Confidence" className={SELECT_CLASS} value={filters.confidence ?? ''} onChange={(e) => setFilters((f) => ({ ...f, page: 1, confidence: (e.target.value || undefined) as AltReviewFilters['confidence'] }))}>
          <option value="">Any confidence</option>
          <option value="high">High confidence</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={!!filters.hasIssues} onChange={(e) => setFilters((f) => ({ ...f, page: 1, hasIssues: e.target.checked }))} />
          Has photo issues
        </label>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={!!filters.needsManual} onChange={(e) => setFilters((f) => ({ ...f, page: 1, needsManual: e.target.checked }))} />
          Needs a person
        </label>
        {t && (
          <span className="text-sm text-muted-foreground">
            {review.data!.totalProducts} products · {t.drafts} drafts · {t.needsManual} need a person · {t.withIssues} with photo issues
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy || highIds.length === 0}
          onClick={() => window.confirm(`Approve ${highIds.length} high-confidence drafts on this page? They go live immediately.`) && bulk.mutate({ kind: 'ids', ids: highIds, onlyHigh: true })}
        >
          Approve all high-confidence drafts on this page ({highIds.length})
        </Button>
        <Button
          variant="outline"
          disabled={busy || pageReadyIds.length === 0}
          onClick={() => window.confirm(`Approve all ${pageReadyIds.length} ready drafts on this page, including medium and low confidence? They go live immediately.`) && bulk.mutate({ kind: 'ids', ids: pageReadyIds, onlyHigh: false })}
        >
          Approve page ({pageReadyIds.length})
        </Button>
        <span className="self-center text-xs text-muted-foreground">Keys: J/K next/previous product · A approve product · E edit · R reject</span>
      </div>

      {notice && (
        <p role="status" className={notice.type === 'ok' ? 'text-sm text-emerald-700' : 'text-sm text-red-700'}>
          {notice.text}
        </p>
      )}

      {review.isError ? (
        <ErrorState message="Could not load the drafts." error={review.error} onRetry={() => void review.refetch()} />
      ) : products.length === 0 && !review.isLoading ? (
        <p className="rounded-lg border p-6 text-center text-muted-foreground">No drafts waiting. Generate some on the first tab.</p>
      ) : (
        <div className="space-y-4">
          {products.map((p, i) => (
            <AltReviewCard
              key={p.productId}
              ref={(el) => {
                cards.current[i] = el;
              }}
              product={p}
              focused={i === focused}
              onFocus={() => setFocused(i)}
              actions={actions}
              onApproveProduct={() => window.confirm(`Approve every ready draft for "${p.name}"? They go live immediately.`) && bulk.mutate({ kind: 'product', productId: p.productId })}
            />
          ))}
        </div>
      )}

      {(review.data?.totalProducts ?? 0) > 25 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={(filters.page ?? 1) <= 1} onClick={() => setFilters((f) => ({ ...f, page: (f.page ?? 1) - 1 }))}>
            Previous
          </Button>
          <span>
            Page {filters.page ?? 1} of {Math.ceil((review.data?.totalProducts ?? 0) / 25)}
          </span>
          <Button size="sm" variant="outline" disabled={(filters.page ?? 1) * 25 >= (review.data?.totalProducts ?? 0)} onClick={() => setFilters((f) => ({ ...f, page: (f.page ?? 1) + 1 }))}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
