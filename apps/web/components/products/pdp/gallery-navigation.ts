/**
 * Pure navigation maths for the product gallery.
 *
 * Kept out of the component so the rules that matter for correctness — which
 * slide is active after the media set changes, and when a drag counts as a
 * swipe — are directly testable without a DOM.
 */

/** Distance in px a horizontal drag must cover before it commits to a slide. */
export const SWIPE_COMMIT_PX = 45;

/**
 * Which slide is showing, given the id the shopper last selected.
 *
 * The active slide is DERIVED, never stored as an index. When a variant change
 * swaps the media set, an id that is still present keeps its place and one
 * that is gone falls back to the first slide — both in the same render, so
 * there is no frame where the index points outside the new gallery.
 */
export function resolveActiveIndex(slideIds: readonly string[], activeId: string | null): number {
  if (slideIds.length === 0) return 0;
  if (!activeId) return 0;
  const i = slideIds.indexOf(activeId);
  return i >= 0 ? i : 0;
}

/** Wrap an index into range, so prev/next cycle instead of dead-ending. */
export function wrapIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return ((index % count) + count) % count;
}

/**
 * Direction a finished drag resolves to: 1 = next, -1 = previous, 0 = snap back.
 * `axisLocked` is false when the gesture was judged a vertical page scroll.
 */
export function swipeDirection(dx: number, axisLocked: boolean): -1 | 0 | 1 {
  if (!axisLocked) return 0;
  if (Math.abs(dx) < SWIPE_COMMIT_PX) return 0;
  return dx < 0 ? 1 : -1;
}
