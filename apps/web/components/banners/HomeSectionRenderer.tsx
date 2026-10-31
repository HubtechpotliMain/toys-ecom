import type { ReactNode } from 'react';
import type { BannerSlotDto, HomepageBannersPayload } from '@repo/types';
import { BannerRenderer } from './BannerRenderer';

export type HomeSectionKey =
  | 'hero'
  | 'categories'
  | 'trending'
  | 'deals'
  | 'featured_products'
  | 'shop_by_age'
  | 'shop_by_budget'
  | 'shop_by_occasion'
  | 'brands'
  | 'collections'
  | 'ai_picks'
  | 'new_arrivals'
  | 'best_sellers'
  | 'choose_your_adventure'
  | 'why_khilona'
  | 'testimonials'
  | 'newsletter'
  | 'footer';

/** Slot positions that inject before/after a catalog section key */
const BEFORE_MAP: Partial<Record<HomeSectionKey, string[]>> = {
  categories: ['before_categories'],
  featured_products: ['before_featured_products'],
  collections: ['before_collections'],
  brands: ['before_brands'],
};

const AFTER_MAP: Partial<Record<HomeSectionKey, string[]>> = {
  hero: ['after_hero_animation', 'after_train_arrival'],
  categories: ['after_categories'],
  featured_products: ['after_featured_products'],
  collections: ['after_collections'],
  brands: ['after_brands'],
  newsletter: ['footer'],
};

/** Sections that can be on screen at load; every other one gets `cv-auto`
 *  (rendering skipped until near the viewport; see globals.css). */
const ABOVE_THE_FOLD = new Set<HomeSectionKey>(['hero', 'categories']);

interface HomeSectionRendererProps {
  banners: HomepageBannersPayload | null;
  sections: Array<{ key: HomeSectionKey; node: ReactNode }>;
}

function renderSlots(
  byPosition: Record<string, BannerSlotDto[]>,
  positions: string[],
  priority = false,
) {
  return positions.flatMap((pos) =>
    (byPosition[pos] ?? []).map((slot) => (
      <BannerRenderer
        key={slot.id}
        slot={slot}
        priority={priority && pos === 'hero'}
        className={
          pos === 'hero'
            ? 'w-full md:px-4 lg:mx-auto lg:w-4/5 lg:max-w-[1440px] lg:px-0'
            : 'mx-auto w-full max-w-[1600px] px-0 md:px-4'
        }
      />
    )),
  );
}

export function HomeSectionRenderer({ banners, sections }: HomeSectionRendererProps) {
  const byPosition = banners?.byPosition ?? {};

  return (
    <>
      {renderSlots(byPosition, ['hero'], true)}
      {sections.map(({ key, node }) => {
        const before = BEFORE_MAP[key] ?? [];
        const after = AFTER_MAP[key] ?? [];

        return (
          <div key={key} data-home-section={key} className={ABOVE_THE_FOLD.has(key) ? undefined : 'cv-auto'}>
            {renderSlots(byPosition, before)}
            {node}
            {renderSlots(byPosition, after)}
          </div>
        );
      })}
      {renderSlots(
        byPosition,
        Object.keys(byPosition).filter((p) => p === 'custom'),
      )}
    </>
  );
}
