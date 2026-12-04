'use client';

import { forwardRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/utils';
import type { AltReviewImage, AltReviewProduct } from '@/lib/api/alt-gallery';
import { ProviderBadge } from '@/components/ai/provider-badge';

export const ISSUE_LABEL: Record<string, string> = {
  watermark: 'Watermark',
  other_brand_logo: "Another brand's logo",
  promotional_text_overlay: 'Promo text on photo',
  low_resolution: 'Low resolution',
  blurry: 'Blurry',
  cropped_product: 'Product cropped',
  poor_lighting: 'Poor lighting',
  busy_background: 'Busy background',
  wrong_product: 'Wrong product?',
  duplicate_of_other_image: 'Duplicate photo',
  text_heavy: 'Mostly text',
};
const WARNING_LABEL: Record<string, string> = {
  check_claim: 'Check the claim (safety/certification words)',
  decorative_main_image: 'Main photo marked decorative',
};
const CONFIDENCE_CLS: Record<string, string> = {
  high: 'bg-emerald-100 text-emerald-800',
  medium: 'bg-amber-100 text-amber-800',
  low: 'bg-red-100 text-red-800',
};

export interface TileActions {
  approve: (img: AltReviewImage, alt: string | undefined, decorative: boolean) => void;
  reject: (img: AltReviewImage) => void;
  busy: boolean;
}

function ImageTile({ img, productName, actions }: { img: AltReviewImage; productName: string; actions: TileActions }) {
  const [text, setText] = useState(img.newAlt);
  const [decorative, setDecorative] = useState(img.decorative);
  const edited = text.trim() !== img.newAlt.trim();
  const len = text.trim().length;
  const lengthCls = decorative ? 'text-muted-foreground' : len < 20 || len > 150 ? 'text-red-700' : len > 125 ? 'text-amber-700' : 'text-muted-foreground';
  const manual = img.status === 'needs_manual';
  const canApprove = decorative || (len >= 5 && len <= 255 && (!manual || edited));

  return (
    <li className={cn('flex flex-col gap-2 rounded-lg border p-3', manual && 'border-amber-400 bg-amber-50/50')} data-draft-id={img.draftId}>
      <a href={img.imageUrl} target="_blank" rel="noreferrer" className="block focus:outline-none focus:ring-2 focus:ring-ring" aria-label={`Open photo ${img.position} of ${productName} full size`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- review thumbnail (320px rendition), lazy */}
        <img src={img.thumbUrl} alt="" loading="lazy" decoding="async" className="aspect-square w-full rounded bg-muted object-contain" />
      </a>
      <div className="flex flex-wrap gap-1 text-[11px] font-medium">
        <span className="rounded bg-muted px-1.5 py-0.5">#{img.position} · {img.view.replace(/_/g, ' ')}</span>
        <span className={cn('rounded px-1.5 py-0.5', CONFIDENCE_CLS[img.confidence] ?? 'bg-muted')}>{img.confidence} confidence</span>
        <ProviderBadge provider={img.provider} className="px-1.5 py-0 text-[11px]" />
        {img.usageCount > 1 && <span className="rounded bg-blue-100 px-1.5 py-0.5 text-blue-800">Used in {img.usageCount} products</span>}
        {img.issues.map((i) => (
          <span key={i} className="rounded bg-orange-100 px-1.5 py-0.5 text-orange-800">
            {ISSUE_LABEL[i] ?? i}
          </span>
        ))}
        {img.warnings.map((w) => (
          <span key={w} className="rounded bg-yellow-100 px-1.5 py-0.5 text-yellow-900">
            {WARNING_LABEL[w] ?? w}
          </span>
        ))}
      </div>
      {manual && <p className="text-xs font-medium text-amber-800">Needs a person: {img.needsManualReason}</p>}
      <p className="text-xs text-muted-foreground">
        Now: {img.currentAlt?.trim() ? <s>{img.currentAlt}</s> : <em>no alt text</em>}
      </p>
      <label className="text-xs font-medium" htmlFor={`alt-${img.draftId}`}>
        New alt text
      </label>
      <textarea
        id={`alt-${img.draftId}`}
        value={decorative ? '' : text}
        disabled={decorative}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        maxLength={255}
        className="w-full rounded-md border border-input bg-background p-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
      />
      <div className="flex items-center justify-between text-xs">
        <span className={cn('tabular-nums', lengthCls)}>{decorative ? 'decorative: alt=""' : `${len} characters (aim 60–125)`}</span>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={decorative} onChange={(e) => setDecorative(e.target.checked)} />
          Decorative
        </label>
      </div>
      {img.note && <p className="text-xs text-muted-foreground">Note: {img.note}</p>}
      <div className="mt-auto flex gap-2">
        <Button size="sm" disabled={actions.busy || !canApprove} onClick={() => actions.approve(img, edited || manual ? text.trim() : undefined, decorative)} aria-label={`Approve alt text for photo ${img.position}`}>
          ✓ {edited ? 'Approve edit' : 'Approve'}
        </Button>
        <Button size="sm" variant="outline" disabled={actions.busy} onClick={() => actions.reject(img)} aria-label={`Reject alt text for photo ${img.position}`}>
          ✗ Reject
        </Button>
      </div>
    </li>
  );
}

export const AltReviewCard = forwardRef<HTMLElement, { product: AltReviewProduct; focused: boolean; onFocus: () => void; onApproveProduct: () => void; actions: TileActions }>(
  function AltReviewCard({ product, focused, onFocus, onApproveProduct, actions }, ref) {
    const ready = product.images.filter((i) => i.status === 'draft').length;
    return (
      <section
        ref={ref}
        tabIndex={-1}
        onFocus={onFocus}
        aria-label={`Alt text drafts for ${product.name}`}
        className={cn('rounded-xl border bg-card p-4 focus:outline-none', focused && 'ring-2 ring-primary')}
      >
        <header className="mb-3 flex flex-wrap items-center gap-2">
          <Link href={`/products/${product.productId}`} className="font-semibold hover:underline">
            {product.name}
          </Link>
          <span className="text-xs text-muted-foreground">{product.images.length} photo(s)</span>
          <Button size="sm" className="ml-auto" disabled={actions.busy || ready === 0} onClick={onApproveProduct}>
            Approve all for this product ({ready})
          </Button>
        </header>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {product.images.map((img) => (
            <ImageTile key={img.draftId} img={img} productName={product.name} actions={actions} />
          ))}
        </ul>
      </section>
    );
  },
);
