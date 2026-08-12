import type { ContentSectionDto, AgeGroupDto } from '@repo/types';
import { ImageCardCarouselSection } from './ImageCardCarouselSection';
import { ShopByAgeSection } from './ShopByAgeSection';

interface Props {
  sections: ContentSectionDto[];
  ageGroups?: AgeGroupDto[];
}

function renderSection(section: ContentSectionDto, ageGroups: AgeGroupDto[]) {
  const config = section.config as Record<string, unknown>;

  switch (section.type) {
    case 'IMAGE_CARD_CAROUSEL':
      return <ImageCardCarouselSection key={section.id} section={section} />;

    case 'SHOP_BY_AGE':
      return (
        <ShopByAgeSection
          key={section.id}
          ageGroups={ageGroups}
          title={section.title ?? 'Shop by Age'}
          subtitle={section.subtitle ?? undefined}
        />
      );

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
export function MerchandisingSectionRenderer({ sections, ageGroups = [] }: Props) {
  return (
    <>
      {sections.map((section) => {
        try {
          return renderSection(section, ageGroups);
        } catch {
          return null;
        }
      })}
    </>
  );
}
