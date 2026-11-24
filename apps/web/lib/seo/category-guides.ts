/**
 * Which published buying guides belong on which category page.
 *
 * Blog posts have no category or tag in the CMS, so the relationship is
 * recorded here by slug (source: docs/seo/2026-11-24-mission/CONTENT_STRATEGY.md §5).
 * A guide is only ever linked when the CMS currently lists that slug as
 * published, so a renamed or unpublished post drops out instead of 404ing.
 */
const GUIDES_BY_CATEGORY: Record<string, string[]> = {
  'remote-control-rc': [
    'best-remote-control-cars-under-1000-for-kids',
    'best-rc-cars-for-a-soon-to-be-4-year-old',
    'best-rc-animals-2026',
    'best-robot-toys-for-boys-under-1000',
  ],
  'action-figure': ['best-anime-action-figures-under-1000'],
  'musical-toy': ['musical-toys-under-500-india'],
  'plush-soft-toys': [
    'best-teddy-bears-for-babies',
    'best-hindu-god-soft-toys-online-india',
    'soft-toy-gifts-for-little-girls-diwali-birthday',
  ],
  'educational-learning': [
    'educational-toys-for-kids',
    'best-educational-learning-toys-for-5-year-old',
    'best-robot-toys-for-boys-under-1000',
  ],
  'role-pretend-play': ['which-are-the-best-kitchen-sets-for-kids-in-india'],
  'arts-crafts': ['best-jewellery-making-kits-for-kids-online'],
  'outdoor-sports': ['best-outside-toys-for-children'],
};

export interface CategoryGuide {
  slug: string;
  title: string;
  href: string;
}

const MAX_GUIDES = 4;

/** Guides for a category, limited to posts the CMS says are published. */
export function guidesForCategory(
  categorySlug: string,
  publishedPosts: Array<{ slug: string; title: string }>,
): CategoryGuide[] {
  const wanted = GUIDES_BY_CATEGORY[categorySlug.toLowerCase()];
  if (!wanted?.length) return [];
  const bySlug = new Map(publishedPosts.map((p) => [p.slug.toLowerCase(), p]));
  const guides: CategoryGuide[] = [];
  for (const slug of wanted) {
    const post = bySlug.get(slug);
    if (!post?.title?.trim()) continue;
    guides.push({ slug: post.slug, title: post.title.trim(), href: `/blog/${post.slug}` });
    if (guides.length >= MAX_GUIDES) break;
  }
  return guides;
}

/** True when the mapping knows this category at all (skips a pointless fetch). */
export function categoryHasGuides(categorySlug: string): boolean {
  return Boolean(GUIDES_BY_CATEGORY[categorySlug.toLowerCase()]?.length);
}
