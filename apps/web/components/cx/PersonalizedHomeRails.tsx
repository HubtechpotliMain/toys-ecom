'use client';

import { useQuery } from '@tanstack/react-query';
import { cxApi } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';
import { clientAuth } from '@/lib/auth-client';
import { RecommendationCarousel } from '@/components/recommendations/RecommendationCarousel';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { ShopContainer } from '@/components/layout/ShopContainer';

/** Client-side personalized rails driven by CX homepage API (event-driven sections) */
export function PersonalizedHomeRails() {
  const { token } = useAuth();
  const guestId = clientAuth.getGuestId();

  const { data } = useQuery({
    queryKey: ['cx', 'homepage', token ?? guestId],
    queryFn: async () => {
      const res = await cxApi.getHomepage(token, guestId);
      return res.data;
    },
    staleTime: 60_000,
  });

  if (!data?.sections?.length) return null;

  const productSections = data.sections.filter((s) =>
    ['continue_shopping', 'recently_viewed', 'trending', 'new_arrivals', 'based_on_wishlist'].includes(s),
  );

  if (!productSections.length) return null;

  return (
    <ShopContainer>
      <div className="space-y-10 py-8">
        <SectionHeader
          title="Picked for you"
          subtitle="Personalized from your browsing, wishlist, and preferences"
        />
        {productSections.map((section) => {
          const block =
            section === 'based_on_wishlist'
              ? 'related'
              : (section as 'continue_shopping' | 'recently_viewed' | 'trending' | 'new_arrivals');
          const title =
            section === 'continue_shopping'
              ? 'Continue shopping'
              : section === 'recently_viewed'
                ? 'Recently viewed'
                : section === 'based_on_wishlist'
                  ? 'Based on your wishlist'
                  : section === 'new_arrivals'
                    ? // Not chosen for this shopper, and not by where they are: say what the rail is.
                      'New arrivals'
                    : 'Trending now';
          return <RecommendationCarousel key={section} block={block} title={title} />;
        })}
      </div>
    </ShopContainer>
  );
}
