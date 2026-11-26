'use client';

import { useEffect, useRef, useState } from 'react';
import type { SearchView } from '@repo/types';
import { ProductListingLoadMore } from '@/components/products/ProductListingLoadMore';
import { ProductCardSkeleton } from '@/components/products/card/ProductCardSkeleton';
import { useRolloutFlag } from '@/components/flags/RolloutFlags';
import { CONSENT_CHANGED_EVENT, readConsent } from '@/lib/analytics/consent';
import { isHistoryTraversal } from '@/hooks/use-load-more-products';
import { fetchHomeFeed, HOME_FEED_PAGE_SIZE, startHomeFeed, storedFirstPage, type HomeFeedPage } from '@/lib/home-feed';

/** Start fetching when the section is within one screen of the viewport. */
const NEAR = '0px 0px 100% 0px';
const GRID = 'grid grid-cols-2 items-stretch gap-1.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 lg:gap-4';

/**
 * Personalisation needs the shopper's consent. The banner's "marketing"
 * choice is the one that covers building a picture of what someone likes;
 * without it the feed is the one everybody gets ("Popular toys").
 */
function hasPersonalisationConsent(): boolean {
  return readConsent()?.marketing === true;
}

/**
 * The home page's last section: every product in the shop, once, as an
 * endless grid, so a shopper who has seen the rails above always has
 * somewhere to go next.
 *
 * Behind `HOME_FEED_ENABLED`. Client-only and fetched only when the shopper
 * gets near it, so it costs the first view of the home page nothing: no
 * request, no markup, no effect on the largest paint.
 *
 * The heading claims "for you" only when the API says the order really
 * leans on this shopper's own viewing; otherwise it says what it is.
 */
export function HomeFeed() {
  const enabled = useRolloutFlag('HOME_FEED_ENABLED');
  const sentinel = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [first, setFirst] = useState<HomeFeedPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [personal, setPersonal] = useState(false);

  // Consent is read in the browser only, and followed when it changes.
  // Coming Back to the home page: rebuild the section at once from the first
  // page this tab already has, so the list below can put the shopper back on
  // the product they left from (it restores the later pages itself).
  const restored = useRef(false);
  useEffect(() => {
    const read = () => setPersonal(hasPersonalisationConsent());
    const consent = hasPersonalisationConsent();
    setPersonal(consent);
    if (isHistoryTraversal()) {
      const stored = storedFirstPage(consent);
      if (stored) {
        restored.current = true;
        setFirst(stored);
        setNear(true);
      }
    }
    window.addEventListener(CONSENT_CHANGED_EVENT, read);
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, read);
  }, []);

  useEffect(() => {
    const el = sentinel.current;
    if (!enabled || near || !el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: NEAR });
    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled, near]);

  useEffect(() => {
    if (!enabled || !near) return;
    // Restored from this tab's own copy: nothing to fetch this time.
    if (restored.current) {
      restored.current = false;
      return;
    }
    const controller = new AbortController();
    setFailed(false);
    setFirst(null);
    fetchHomeFeed({ personal, signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        if (!res.data?.items.length) return setFailed(true);
        startHomeFeed(personal, res.data);
        setFirst(res.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [enabled, near, personal, attempt]);

  if (!enabled) return null;

  const forYou = first?.personalised === true;
  return (
    <section ref={sentinel} aria-labelledby="home-feed-title" className="py-8 md:py-12">
      <div className="mp-container">
        <header className="mb-5">
          <h2 id="home-feed-title" className="font-display text-xl font-bold text-surface-ink sm:text-2xl">
            {forYou ? 'Aapke liye' : 'Popular toys'}
          </h2>
          <p className="mt-1 text-sm text-surface-ink-muted">
            {forYou ? 'Picked from the kinds of toys you have been looking at.' : 'Keep scrolling: every toy in the shop is here.'}
          </p>
        </header>

        {first ? (
          <ProductListingLoadMore
            // A different order (consent changed) is a different list.
            key={forYou ? 'for-you' : 'popular'}
            initialProducts={first.items as unknown as SearchView[]}
            page={1}
            limit={HOME_FEED_PAGE_SIZE}
            total={first.total}
            source={{ kind: 'feed' }}
            filters={{}}
            pathname="/"
            searchParams={{ feed: forYou ? 'for-you' : 'popular' }}
            paged={false}
            always
            surface="home_feed"
            listId={forYou ? 'for-you' : 'popular'}
          />
        ) : failed ? (
          <div className="rounded-friendly border border-mp-border px-4 py-8 text-center">
            <p className="text-sm text-surface-ink-muted">We couldn&apos;t load more toys just now.</p>
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="mt-3 inline-flex min-h-11 items-center rounded-button border border-mp-border px-4 text-sm font-semibold hover:bg-mp-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500"
            >
              Try again
            </button>
          </div>
        ) : (
          // The same grid and card shape the products will take, so nothing moves when they arrive.
          <div className={GRID} aria-hidden>
            {Array.from({ length: 8 }, (_, i) => (
              <ProductCardSkeleton key={i} variant="catalog" quiet />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
