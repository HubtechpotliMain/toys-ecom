/**
 * Banner impressions, counted when a banner is actually seen.
 *
 * Every BannerCard used to POST an impression as it mounted, so a homepage
 * view fired one request per banner item, hidden slider slides included:
 * 28 POSTs with up to 31 API requests in flight at once (measured on a
 * production build, 24 Nov 2026), competing with the hero image and the
 * shopper's first taps. Now:
 *
 * - one shared IntersectionObserver counts a banner the first time at least
 *   half of it is on screen (slides translated out of a clipped slider are not
 *   intersecting, so they count when shown), once per page view;
 * - sends wait for an idle moment and go out at most two at a time.
 */
const VISIBLE_RATIO = 0.5;
const MAX_IN_FLIGHT = 2;

type Send = (itemId: string) => Promise<unknown>;

export function createImpressionTracker(send: Send, schedule: (fn: () => void) => void = idle) {
  const seen = new Set<string>();
  const queue: string[] = [];
  const targets = new Map<Element, string>();
  let inFlight = 0;
  let scheduled = false;
  let observer: IntersectionObserver | null = null;

  const pump = () => {
    scheduled = false;
    while (inFlight < MAX_IN_FLIGHT && queue.length) {
      const id = queue.shift()!;
      inFlight++;
      void send(id)
        .catch(() => undefined)
        .finally(() => {
          inFlight--;
          pump();
        });
    }
  };

  const enqueue = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    queue.push(id);
    if (!scheduled) {
      scheduled = true;
      schedule(pump);
    }
  };

  const getObserver = () => {
    if (observer || typeof IntersectionObserver === 'undefined') return observer;
    observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting || e.intersectionRatio < VISIBLE_RATIO) continue;
          const id = targets.get(e.target);
          observer!.unobserve(e.target);
          targets.delete(e.target);
          if (id) enqueue(id);
        }
      },
      { threshold: VISIBLE_RATIO },
    );
    return observer;
  };

  /** Start watching a banner; returns a cleanup for the effect. */
  return function observe(el: Element | null, itemId: string): () => void {
    if (!el || seen.has(itemId)) return () => undefined;
    const io = getObserver();
    if (!io) {
      // No IntersectionObserver (very old browser): count it, still throttled.
      enqueue(itemId);
      return () => undefined;
    }
    targets.set(el, itemId);
    io.observe(el);
    return () => {
      io.unobserve(el);
      targets.delete(el);
    };
  };
}

function idle(fn: () => void) {
  const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void })
    .requestIdleCallback;
  if (ric) ric(fn, { timeout: 2000 });
  else setTimeout(fn, 300);
}
