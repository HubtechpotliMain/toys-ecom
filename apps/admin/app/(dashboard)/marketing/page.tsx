'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { HubTile, HubTileGrid } from '@/components/hub-tile';
import { ErrorState } from '@/components/error-state';
import { marketingApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { Ticket, Percent, Megaphone, Users, Workflow } from 'lucide-react';

export default function MarketingOverviewPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.marketing.overview,
    queryFn: async () => {
      const res = await marketingApi.getOverview();
      return res.data as {
        coupons: { total: number; active: number };
        promotions: { total: number; active: number };
        campaigns: { total: number };
        segments: { total: number };
        automations: { total: number };
        couponUsage: { total: number; totalDiscount: string };
      } | null;
    },
  });

  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;

  const stats = [
    { label: 'Active Coupons', value: data?.coupons?.active ?? 0, total: data?.coupons?.total ?? 0, icon: Ticket, href: '/marketing/coupons' },
    { label: 'Active Promotions', value: data?.promotions?.active ?? 0, total: data?.promotions?.total ?? 0, icon: Percent, href: '/marketing/promotions' },
    { label: 'Campaigns', value: data?.campaigns?.total ?? 0, icon: Megaphone, href: '/marketing/ai' },
    { label: 'Segments', value: data?.segments?.total ?? 0, icon: Users, href: '/marketing/analytics' },
    { label: 'Automations', value: data?.automations?.total ?? 0, icon: Workflow, href: '/marketing/analytics' },
  ];

  return (
    <>
      <PageHeader
        title="Marketing Hub"
        description="Enterprise marketing automation — coupons, promotions, campaigns, and growth tools"
      />

      <HubTileGrid>
        {stats.map((s) => (
          <HubTile
            key={s.label}
            label={s.label}
            value={s.value}
            hint={'total' in s && s.total !== undefined ? `${s.total} total` : undefined}
            icon={s.icon}
            href={s.href}
            loading={isLoading}
          />
        ))}
      </HubTileGrid>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Coupon Performance</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="h-12 animate-pulse rounded bg-muted" />
          ) : (
            <div className="flex gap-8">
              <div>
                <p className="text-2xl font-bold">{data?.couponUsage?.total ?? 0}</p>
                <p className="text-sm text-muted-foreground">Total redemptions</p>
              </div>
              <div>
                <p className="text-2xl font-bold">₹{Number(data?.couponUsage?.totalDiscount ?? 0).toLocaleString('en-IN')}</p>
                <p className="text-sm text-muted-foreground">Total discount given</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
