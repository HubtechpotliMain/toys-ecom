'use client';

import { useQuery } from '@tanstack/react-query';
import { AnnouncementBar } from '@repo/ui/patterns/announcement-bar';
import { cmsApi } from '@/lib/api';
import type { AnnouncementItem } from '@repo/types';

const FALLBACK: AnnouncementItem[] = [
  { id: 'f0', message: '🎁 Free Shipping on Eligible Orders', linkUrl: null, openInNewTab: false, isActive: true, sortOrder: 0 },
  { id: 'f1', message: '🚚 Fast Delivery Across India',       linkUrl: null, openInNewTab: false, isActive: true, sortOrder: 1 },
  { id: 'f2', message: '💳 Cash on Delivery Available',       linkUrl: null, openInNewTab: false, isActive: true, sortOrder: 2 },
  { id: 'f3', message: '↩ Easy Returns',                      linkUrl: null, openInNewTab: false, isActive: true, sortOrder: 3 },
];

export function AnnouncementBarClient({ initialItems }: { initialItems?: AnnouncementItem[] | null }) {
  const { data } = useQuery({
    queryKey: ['announcement-bar'],
    queryFn: async () => {
      const res = await cmsApi.getAnnouncementBar();
      const items = res.data;
      return Array.isArray(items) && items.length > 0 ? items : FALLBACK;
    },
    staleTime: 60_000,
    placeholderData: FALLBACK,
    // Server-rendered list (see SiteChrome). Fresh for staleTime, so a page
    // view no longer triggers its own request for it.
    ...(initialItems ? { initialData: initialItems, initialDataUpdatedAt: Date.now() } : {}),
  });

  return <AnnouncementBar items={data ?? FALLBACK} />;
}
