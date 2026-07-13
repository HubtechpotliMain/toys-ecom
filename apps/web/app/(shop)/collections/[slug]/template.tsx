import { CollectionPageEnter } from '@/components/collections/CollectionPageEnter';

/**
 * Remounts on slug change so the enter motion runs once per journey.
 * Animation is non-blocking — content is already in the tree.
 */
export default function CollectionSlugTemplate({ children }: { children: React.ReactNode }) {
  return <CollectionPageEnter>{children}</CollectionPageEnter>;
}
