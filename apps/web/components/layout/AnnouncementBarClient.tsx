'use client';

import { useQuery } from '@tanstack/react-query';
import { AnnouncementBar } from '@repo/ui/patterns/announcement-bar';
import { catalogApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const FALLBACK = [
  'Free shipping on orders above ₹999',
  'Cash on Delivery available',
  'Easy 7-day returns',
  'Same day dispatch on select items',
];

export function AnnouncementBarClient() {
  const { data } = useQuery({
    queryKey: queryKeys.homepage,
    queryFn: async () => {
      const res = await catalogApi.getHomepage();
      return res.data?.announcements ?? FALLBACK;
    },
    staleTime: 60_000,
    placeholderData: FALLBACK,
  });

  return <AnnouncementBar messages={data ?? FALLBACK} />;
}
