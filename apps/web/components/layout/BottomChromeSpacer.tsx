'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

/**
 * Reserves document height for the fixed chrome pinned to the bottom of the
 * viewport, so the last lines of the footer are never stranded underneath it.
 *
 * Two bars can be present, and they stack rather than overlap:
 *
 *   bottom nav      3.5rem + safe-area   every route below lg
 *   purchase CTA    4.25rem              product routes below md
 *
 * This has to live at document level, not on the product page's own <article>:
 * the footer renders after the article, so padding on the article leaves the
 * footer's final rows — the phone number and legal line — sitting behind the
 * purchase bar with no scroll left to reveal them.
 *
 * Client-gated on purpose. Reading the path from `headers()` in SiteChrome
 * would opt every route in the application into dynamic rendering, which is
 * the exact trade this layout already decided against for the homepage chrome.
 */
export function BottomChromeSpacer() {
  const pathname = usePathname();
  const hasPurchaseBar = pathname?.startsWith('/products/') ?? false;

  return (
    <div
      aria-hidden="true"
      className={cn(
        'lg:hidden',
        // The nav applies the safe-area inset itself, so its real height is
        // 3.5rem + inset; reserve the inset here too or notched phones lose it.
        hasPurchaseBar
          ? 'h-[calc(7.75rem+env(safe-area-inset-bottom))] md:h-[calc(3.5rem+env(safe-area-inset-bottom))]'
          : 'h-[calc(3.5rem+env(safe-area-inset-bottom))]',
      )}
    />
  );
}
