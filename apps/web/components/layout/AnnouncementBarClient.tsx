'use client';

import { useQuery } from '@tanstack/react-query';
import { AnnouncementBar } from '@repo/ui/patterns/announcement-bar';
import { catalogApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const FALLBACK = 'Free shipping on orders above ₹999';

export function AnnouncementBarClient() {
  const { data } = useQuery({
    queryKey: queryKeys.homepage,
    queryFn: async () => {
      const res = await catalogApi.getHomepage();
      return res.data?.announcements ?? [FALLBACK];
    },
    staleTime: 60_000,
    placeholderData: [FALLBACK],
  });

  const message = (data ?? [FALLBACK])[0] ?? FALLBACK;

  return <AnnouncementBar message={message} />;
}
