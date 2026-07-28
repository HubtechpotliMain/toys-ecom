'use client';

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { WidgetShell } from '@/components/widgets/widget-shell';
import { WidgetErrorBoundary } from '@/components/widgets/widget-error-boundary';
import { StatCardSkeleton } from '@/components/skeletons';
import { marketingApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useApi } from '@/lib/hooks/use-api';

function MarketingDashboardSection({ days }: { days: number }) {
  const { data, isLoading, isError, error, refetch } = useApi({
    queryKey: queryKeys.marketing.analytics(days),
    queryFn: async () => {
      const res = await marketingApi.getAnalytics(days);
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to load analytics');
      return res.data as {
        events: { total: number; processed: number };
        coupons: { usage: number; totalDiscount: string };
        eventBreakdown: Array<{ eventType: string; count: number }>;
      };
    },
  });

  return (
    <WidgetErrorBoundary name="Marketing Analytics" onReset={() => void refetch()}>
      <WidgetShell
        loading={isLoading}
        error={isError ? error : undefined}
        onRetry={() => void refetch()}
        skeleton={
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <StatCardSkeleton key={i} />
            ))}
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 mb-8">
          <Card>
            <CardHeader><CardTitle className="text-sm text-muted-foreground">Events</CardTitle></CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{data?.events?.total ?? 0}</p>
              <p className="text-xs text-muted-foreground">{data?.events?.processed ?? 0} processed</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-sm text-muted-foreground">Coupon Redemptions</CardTitle></CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{data?.coupons?.usage ?? 0}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-sm text-muted-foreground">Discount Given</CardTitle></CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">₹{Number(data?.coupons?.totalDiscount ?? 0).toLocaleString('en-IN')}</p>
            </CardContent>
          </Card>
        </div>
        {!!data?.eventBreakdown?.length && (
          <Card>
            <CardHeader><CardTitle className="text-base">Event Breakdown</CardTitle></CardHeader>
            <CardContent>
              <div className="divide-y">
                {data.eventBreakdown.map((row) => (
                  <div key={row.eventType} className="flex justify-between py-2.5">
                    <span className="text-sm font-medium">{row.eventType}</span>
                    <span className="text-sm text-muted-foreground">{row.count}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </WidgetShell>
    </WidgetErrorBoundary>
  );
}

function MarketingRoiWidget({ days }: { days: number }) {
  const { data, isLoading, isError, error, refetch } = useApi({
    queryKey: queryKeys.marketing.roi(days),
    queryFn: async () => {
      const res = await marketingApi.getRoi(days);
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to load ROI');
      return res.data as {
        metrics: {
          totalEvents: number;
          couponRedemptions: number;
          discountGiven: string;
          estimatedOrders: number;
          estimatedRevenue: string;
          roi: string;
        };
      };
    },
  });

  return (
    <WidgetErrorBoundary name="Marketing ROI" onReset={() => void refetch()}>
      <WidgetShell
        loading={isLoading}
        error={isError ? error : undefined}
        onRetry={() => void refetch()}
        skeleton={<StatCardSkeleton />}
        variant="inline"
      >
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">Est. ROI</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{data?.metrics?.roi ?? '0'}%</p>
          </CardContent>
        </Card>
      </WidgetShell>
    </WidgetErrorBoundary>
  );
}

export default function MarketingAnalyticsPage() {
  const [days, setDays] = useState(30);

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

      <div className="mb-4">
        <MarketingRoiWidget days={days} />
      </div>

      <MarketingDashboardSection days={days} />
    </>
  );
}
