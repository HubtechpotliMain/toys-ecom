'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 mb-8">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{s.label}</CardTitle>
              <s.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="h-8 w-16 animate-pulse rounded bg-muted" />
              ) : (
                <>
                  <p className="text-3xl font-bold">{s.value}</p>
                  <Button variant="link" className="px-0 mt-2 h-auto" asChild>
                    <Link href={s.href}>View →</Link>
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
