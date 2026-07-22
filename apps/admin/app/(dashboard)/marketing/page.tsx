'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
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
                  {'total' in s && s.total !== undefined && (
                    <p className="text-xs text-muted-foreground mt-1">{s.total} total</p>
                  )}
                  <Button variant="link" className="px-0 mt-2 h-auto" asChild>
                    <Link href={s.href}>Manage →</Link>
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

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
