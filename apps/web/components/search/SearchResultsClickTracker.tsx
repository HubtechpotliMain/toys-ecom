'use client';

import type { ReactNode } from 'react';
import { searchApi } from '@/lib/api';
import { trackFirstParty } from '@/lib/analytics/first-party';
import { rememberSearchClick } from '@/lib/search/search-attribution';

interface Props {
  query: string;
  /** Products in display order — position is 1-based within this page. */
  products: Array<{ id: string; slug: string }>;
  /** Rank of the first product on this page (page 2 of 24 → 24). */
  offset: number;
  /** The id the API gave this search; lets a click be tied to it without its words. */
  searchId?: string | null;
  children: ReactNode;
}

/**
 * Reports which result a shopper opened (query, product, position) and
 * remembers it for add-to-cart / purchase attribution. Listens on the
 * container rather than wrapping each card, so the product cards stay the
 * same components every other listing uses.
 */
export function SearchResultsClickTracker({ query, products, offset, searchId, children }: Props) {
  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const link = (e.target as HTMLElement).closest('a[href*="/products/"]');
    if (!link) return;
    const slug = decodeURIComponent(new URL(link.getAttribute('href') ?? '', window.location.origin).pathname.split('/products/')[1]?.split('/')[0] ?? '');
    const index = products.findIndex((p) => p.slug === slug);
    if (index < 0) return;
    const product = products[index]!;
    rememberSearchClick(product, query);
    void searchApi.event({ type: 'click', query, productId: product.id, position: offset + index + 1, surface: 'results' });
    // The same click for the visit-level funnel: ids and position only.
    trackFirstParty('list.click', { surface: 'search', searchId: searchId ?? undefined, productId: product.id, position: offset + index + 1 });
  };
  return (
    // Delegated click listener for analytics only; the links inside are the interactive elements.
    <div onClick={onClick} onAuxClick={onClick}>
      {children}
    </div>
  );
}

/** A link that records that the shopper accepted a spelling suggestion. */
export function CorrectionLink({ href, query, corrected, children }: { href: string; query: string; corrected: string; children: ReactNode }) {
  return (
    <a
      href={href}
      onClick={() => void searchApi.event({ type: 'correction_accepted', query, suggestionType: 'correction', surface: 'results' })}
      data-corrected={corrected}
      data-recovery="did_you_mean"
      className="font-semibold text-joy-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 rounded-sm"
    >
      {children}
    </a>
  );
}
