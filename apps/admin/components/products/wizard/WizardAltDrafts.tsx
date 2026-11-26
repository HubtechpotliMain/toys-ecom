'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { altGalleryApi, type AltProductResult } from '@/lib/api/alt-gallery';

/**
 * The wizard's "Alt text" AI action.
 *
 * It used to draft one image at a time against legacy product_images ids and
 * then call plmApi.setImages(), which deleted and re-inserted every row: the
 * drafts pointed at deleted rows, and the alt text was written straight away
 * without review, to the table the storefront ignores for PIM products. Now
 * the whole gallery goes to the alt-text engine in one call and only drafts
 * are saved; approval happens in Bulk AI SEO → Image alt text.
 */
export function useWizardAltText() {
  const [result, setResult] = useState<AltProductResult | null>(null);
  const generate = useCallback(async (productId: string) => {
    const r = await altGalleryApi.generateProduct(productId, { mode: 'all' });
    setResult(r);
    return r;
  }, []);
  return { result, generate, clear: () => setResult(null) };
}

export function altResultMessage(r: AltProductResult): string {
  if (r.status === 'skipped') {
    return r.skipReason === 'no_images' ? 'Upload product images first.' : 'Nothing to draft for this product.';
  }
  if (r.status === 'failed' && !r.drafted) return `Alt text could not be generated: ${r.error ?? 'unknown error'}`;
  const manual = r.needsManual ? `, ${r.needsManual} need a person` : '';
  return `Alt text drafts ready for ${r.drafted} photo(s)${manual}. Nothing is live until you approve them.`;
}

export function WizardAltDrafts({ productId, result, onClose }: { productId: string; result: AltProductResult | null; onClose: () => void }) {
  if (!result || !result.drafts.length) return null;
  return (
    <section aria-label="Alt text drafts" className="mb-4 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950">
      <div className="mb-2 flex items-center gap-3">
        <strong>Alt text drafts</strong>
        <span className="text-xs text-blue-900">cost {`$${result.costUsd.toFixed(3)}`}</span>
        <Link href={`/bulk-ai-seo/alt-text?productId=${productId}`} className="ml-auto font-medium underline">
          Review and approve
        </Link>
        <button type="button" onClick={onClose} className="text-xs underline" aria-label="Hide alt text drafts">
          Hide
        </button>
      </div>
      <ol className="list-decimal space-y-1 pl-5">
        {result.drafts.map((d) => (
          <li key={d.targetId}>{d.status === 'draft' ? d.alt || <em>decorative (empty alt)</em> : <span className="text-amber-800">Needs a person: {d.reason}</span>}</li>
        ))}
      </ol>
    </section>
  );
}
