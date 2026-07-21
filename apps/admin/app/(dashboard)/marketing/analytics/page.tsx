'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { marketingApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function MarketingAnalyticsPage() {
  const [days, setDays] = useState(30);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.marketing.analytics(days),
    queryFn: async () => {
      const [dashboard, roi] = await Promise.all([
        marketingApi.getAnalytics(days),
        marketingApi.getRoi(days),
      ]);
      return { dashboard: dashboard.data, roi: roi.data };
    },
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  const dashboard = data?.dashboard as {
    events: { total: number; processed: number };
    coupons: { usage: number; totalDiscount: string };
    eventBreakdown: Array<{ eventType: string; count: number }>;
  } | undefined;

  const roi = data?.roi as {
    metrics: {
      totalEvents: number;
      couponRedemptions: number;
      discountGiven: string;
      estimatedOrders: number;
      estimatedRevenue: string;
      roi: string;
    };
  } | undefined;

  return (
    <>
      <PageHeader
        title="Marketing Analytics"
        description="Event-driven performance, ROI, and conversion tracking"
      />

      <div className="mb-6 flex gap-2">
        {[7, 30, 90].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDays(d)}
            className={`rounded-md px-3 py-1.5 text-sm ${days === d ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}
          >
            {d}d
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">Events</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{isLoading ? '—' : dashboard?.events?.total ?? 0}</p>
            <p className="text-xs text-muted-foreground">{dashboard?.events?.processed ?? 0} processed</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">Coupon Redemptions</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{isLoading ? '—' : dashboard?.coupons?.usage ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">Discount Given</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">₹{Number(dashboard?.coupons?.totalDiscount ?? 0).toLocaleString('en-IN')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">Est. ROI</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{roi?.metrics?.roi ?? '0'}%</p>
          </CardContent>
        </Card>
      </div>

      {!!dashboard?.eventBreakdown?.length && (
        <Card>
          <CardHeader><CardTitle className="text-base">Event Breakdown</CardTitle></CardHeader>
          <CardContent>
            <div className="divide-y">
              {dashboard.eventBreakdown.map((row) => (
                <div key={row.eventType} className="flex justify-between py-2.5">
                  <span className="text-sm font-medium">{row.eventType}</span>
                  <span className="text-sm text-muted-foreground">{row.count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
