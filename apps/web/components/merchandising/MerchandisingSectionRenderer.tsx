import type { ContentSectionDto } from '@repo/types';
import { ImageCardCarouselSection } from './ImageCardCarouselSection';

interface Props {
  sections: ContentSectionDto[];
}

function renderSection(section: ContentSectionDto) {
  switch (section.type) {
    case 'IMAGE_CARD_CAROUSEL':
      return <ImageCardCarouselSection key={section.id} section={section} />;

    // SHOP_BY_AGE is intentionally not handled here — it has one canonical
    // placement on the homepage (see ShopByAgeSection usage in app/(shop)/page.tsx),
    // sourced directly from the Age Groups admin list. Rendering it again here
    // from a same-typed ContentSection would double the section on the page.

    case 'PROMO_BANNER':
    case 'EDITORIAL_BANNER':
    case 'HERO_BANNER':
      // Fallback: render as image card carousel if items exist
      return section.items.length > 0 ? (
        <ImageCardCarouselSection key={section.id} section={section} />
      ) : null;

    default:
      // Extensibility: unknown types are silently skipped
      return null;
  }
}

/**
 * Renders CMS-driven merchandising sections from the backend.
 * Each section is isolated — a failure in one section must not crash others.
 */
export function MerchandisingSectionRenderer({ sections }: Props) {
  return (
    <>
      {sections.map((section) => {
        try {
          return renderSection(section);
        } catch {
          return null;
        }
      })}
    </>
  );
}
