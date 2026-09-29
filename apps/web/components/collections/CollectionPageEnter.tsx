import type { ReactNode } from 'react';

interface CollectionPageEnterProps {
  children: ReactNode;
}

/**
 * Soft enter for collection landings.
 *
 * Deliberately a Server Component with a pure-CSS animation. The previous
 * version was a client `motion.div` with `initial={{ opacity: 0 }}`, mounted
 * from the route `template.tsx` — which meant the server HTML for every
 * /collections/[slug] page carried `style="opacity:0"` on the element wrapping
 * the entire page. The content only appeared once framer-motion had hydrated,
 * so a hydration mismatch (reproducible in dev), a failed or slow bundle, or
 * JS disabled left the page blank with all of its products sitting in the DOM.
 *
 * `.animate-collection-enter` (packages/ui/src/globals.css) runs from first
 * paint, needs no JavaScript, and honours prefers-reduced-motion.
 *
 * The heading no longer takes focus on mount: this fires on a normal page load,
 * not just on an in-app navigation, so it moved the caret and the viewport for
 * every visitor — including screen-reader users, who were dropped past the
 * breadcrumb they had just been read.
 */
export function CollectionPageEnter({ children }: CollectionPageEnterProps) {
  return <div className="animate-collection-enter">{children}</div>;
}
