'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { HubTile, HubTileGrid } from '@/components/hub-tile';
import { ErrorState } from '@/components/error-state';
import { cxApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { Activity, Gift, Heart, Sparkles, TrendingUp, Users } from 'lucide-react';

export default function CxOverviewPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.cx.overview(30),
    queryFn: async () => {
      const res = await cxApi.getOverview(30);
      return res.data as {
        profiles: number;
        events: number;
        giftFinderSessions: number;
        wishlistItems: number;
        recommendationImpressions: number;
        recommendationClicks: number;
        ctr: number;
        days: number;
      } | null;
    },
  });

  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;

  const stats = [
    { label: 'CX Profiles', value: data?.profiles ?? 0, icon: Users, href: '/cx/preferences' },
    { label: 'Events (30d)', value: data?.events ?? 0, icon: Activity, href: '/cx/behavior' },
    { label: 'Rec CTR', value: `${data?.ctr ?? 0}%`, icon: TrendingUp, href: '/cx/recommendations' },
    { label: 'Wishlist Items', value: data?.wishlistItems ?? 0, icon: Heart, href: '/cx/wishlist' },
    { label: 'Gift Finder', value: data?.giftFinderSessions ?? 0, icon: Gift, href: '/cx/gift-finder' },
    { label: 'Impressions', value: data?.recommendationImpressions ?? 0, icon: Sparkles, href: '/cx/performance' },
  ];

  return (
    <>
      <PageHeader
        title="Customer Experience Hub"
        description="Enterprise personalization — profiles, recommendations, gift finder, and engagement"
      />

      <HubTileGrid>
        {stats.map((s) => (
          <HubTile
            key={s.label}
            label={s.label}
            value={s.value}
            icon={s.icon}
            href={s.href}
            loading={isLoading}
          />
        ))}
      </HubTileGrid>
    </>
  );
}
