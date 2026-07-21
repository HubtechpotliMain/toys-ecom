'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import {
  AlertTriangle,
  Clock,
  Package,
  RefreshCcw,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { StatsCard } from '@/components/stats-card';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { ordersApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency } from '@/lib/utils';

const ranges = [
  { label: '7 days', value: '7d' },
  { label: '30 days', value: '30d' },
  { label: '90 days', value: '90d' },
];

type Kpis = {
  totalOrders: number;
  revenue: string;
  aov: string;
  todayOrders: number;
  todayRevenue: string;
  pendingOrders: number;
  processingOrders: number;
  shippedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  refundedOrders: number;
  failedPayments: number;
  codOrders: number;
  returnRate: string;
};

type Sla = {
  openOrders: number;
  aging: { under_4h: number; under_24h: number; under_48h: number; over_48h: number };
  byStatus: Record<string, { total: number; breaches: number }>;
  breaches: Array<{
    id: string;
    orderNumber: string;
    status: string;
    ageHours: number;
    stage: string;
    thresholdHours: number;
  }>;
  packing: { avgMinutes: string; completed: number };
  returns: { avgQcHours: string; completed: number; qcThresholdHours: number };
  stageDurations: Array<{ status: string; avg_hours: string; samples: number }>;
  thresholds: Record<string, number>;
};

type Reports = {
  byStatus: Array<{ status: string; count: number; revenue: string }>;
  byChannel: Array<{ channel: string; count: number; revenue: string }>;
  byPayment: Array<{ paymentMethod: string; count: number; revenue: string }>;
  byWarehouse: Array<{ warehouseId: string | null; warehouseName: string; count: number; revenue: string }>;
  daily: Array<{ date: string; orders: number; revenue: string }>;
  returns: { requested: number; refunded: number; rejected: number };
};

export default function OmsAnalyticsPage() {
  const [range, setRange] = useState('30d');

  const kpisQ = useQuery({
    queryKey: queryKeys.orders.kpis(range),
    queryFn: async () => {
      const res = await ordersApi.kpis(range);
      return res.data as Kpis;
    },
  });

  const slaQ = useQuery({
    queryKey: queryKeys.orders.sla,
    queryFn: async () => {
      const res = await ordersApi.sla();
      return res.data as Sla;
    },
  });

  const reportsQ = useQuery({
    queryKey: queryKeys.orders.reports(range),
    queryFn: async () => {
      const res = await ordersApi.reports(range);
      return res.data as Reports;
    },
  });

  const isError = kpisQ.isError || slaQ.isError || reportsQ.isError;
  const refetch = () => {
    void kpisQ.refetch();
    void slaQ.refetch();
    void reportsQ.refetch();
  };

  const kpis = kpisQ.data;
  const sla = slaQ.data;
  const reports = reportsQ.data;

  return (
    <>
      <PageHeader
        title="OMS Analytics"
        description="KPIs, SLA aging, and operational reports"
        actions={
          <div className="flex gap-2">
            {ranges.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => setRange(r.value)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  range === r.value
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        }
      />

      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <>
          <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatsCard title="Orders" value={kpis?.totalOrders ?? '—'} icon={ShoppingCart} loading={kpisQ.isLoading} />
            <StatsCard
              title="Revenue"
              value={kpis ? formatCurrency(kpis.revenue) : '—'}
              icon={TrendingUp}
              loading={kpisQ.isLoading}
            />
            <StatsCard
              title="AOV"
              value={kpis ? formatCurrency(kpis.aov) : '—'}
              icon={Package}
              loading={kpisQ.isLoading}
            />
            <StatsCard
              title="Return rate"
              value={kpis ? `${kpis.returnRate}%` : '—'}
              icon={RefreshCcw}
              loading={kpisQ.isLoading}
            />
          </div>

          <div className="mb-8 grid gap-4 md:grid-cols-4 lg:grid-cols-8">
            {[
              ['Today', kpis?.todayOrders],
              ['Pending', kpis?.pendingOrders],
              ['Processing', kpis?.processingOrders],
              ['Shipped', kpis?.shippedOrders],
              ['Delivered', kpis?.deliveredOrders],
              ['Cancelled', kpis?.cancelledOrders],
              ['Refunded', kpis?.refundedOrders],
              ['Failed pay', kpis?.failedPayments],
            ].map(([label, value]) => (
              <Card key={String(label)}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-semibold">{value ?? '—'}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <section className="mb-10">
            <h2 className="mb-4 text-lg font-semibold">SLA dashboard</h2>
            <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                    <Clock className="h-4 w-4" /> Open orders
                  </CardTitle>
                </CardHeader>
                <CardContent><p className="text-2xl font-semibold">{sla?.openOrders ?? '—'}</p></CardContent>
              </Card>
              {[
                ['< 4h', sla?.aging.under_4h],
                ['4–24h', sla?.aging.under_24h],
                ['24–48h', sla?.aging.under_48h],
                ['> 48h', sla?.aging.over_48h],
              ].map(([label, value]) => (
                <Card key={String(label)}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className={`text-2xl font-semibold ${label === '> 48h' ? 'text-red-600' : ''}`}>
                      {value ?? '—'}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="mb-4 grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Packing TAT</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">
                  Avg {sla?.packing.avgMinutes ?? '—'} min · {sla?.packing.completed ?? 0} completed
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Return QC TAT</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">
                  Avg {sla?.returns.avgQcHours ?? '—'} h · threshold {sla?.returns.qcThresholdHours ?? 48}h ·{' '}
                  {sla?.returns.completed ?? 0} completed
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Stage averages (30d)</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-1 text-sm">
                    {(sla?.stageDurations ?? []).slice(0, 6).map((s) => (
                      <li key={s.status} className="flex justify-between gap-2">
                        <span className="capitalize">{s.status.replace(/_/g, ' ')}</span>
                        <span className="text-muted-foreground">{s.avg_hours}h ({s.samples})</span>
                      </li>
                    ))}
                    {!sla?.stageDurations?.length ? (
                      <li className="text-muted-foreground">No stage samples yet</li>
                    ) : null}
                  </ul>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  SLA breaches
                </CardTitle>
              </CardHeader>
              <CardContent>
                {(sla?.breaches ?? []).length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="py-2 pr-4">Order</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2 pr-4">Stage</th>
                          <th className="py-2 pr-4">Age</th>
                          <th className="py-2">Threshold</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sla!.breaches.map((b) => (
                          <tr key={b.id} className="border-b">
                            <td className="py-2 pr-4">
                              <Link href={`/orders/${b.id}`} className="text-primary hover:underline">
                                {b.orderNumber}
                              </Link>
                            </td>
                            <td className="py-2 pr-4"><StatusBadge status={b.status} /></td>
                            <td className="py-2 pr-4 capitalize">{b.stage}</td>
                            <td className="py-2 pr-4 text-red-600">{b.ageHours}h</td>
                            <td className="py-2">{b.thresholdHours}h</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No open SLA breaches.</p>
                )}
              </CardContent>
            </Card>
          </section>

          <section className="mb-8">
            <h2 className="mb-4 text-lg font-semibold">Reports ({range})</h2>
            <div className="grid gap-4 lg:grid-cols-2">
              <BreakdownCard title="By status" rows={(reports?.byStatus ?? []).map((r) => ({
                key: r.status,
                label: r.status,
                count: r.count,
                revenue: r.revenue,
              }))} />
              <BreakdownCard title="By channel" rows={(reports?.byChannel ?? []).map((r) => ({
                key: r.channel,
                label: r.channel,
                count: r.count,
                revenue: r.revenue,
              }))} />
              <BreakdownCard title="By payment" rows={(reports?.byPayment ?? []).map((r) => ({
                key: r.paymentMethod,
                label: r.paymentMethod,
                count: r.count,
                revenue: r.revenue,
              }))} />
              <BreakdownCard title="By warehouse" rows={(reports?.byWarehouse ?? []).map((r) => ({
                key: r.warehouseId ?? 'none',
                label: r.warehouseName,
                count: r.count,
                revenue: r.revenue,
              }))} />
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Returns requested</CardTitle></CardHeader>
                <CardContent><p className="text-2xl font-semibold">{reports?.returns.requested ?? '—'}</p></CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Returns refunded</CardTitle></CardHeader>
                <CardContent><p className="text-2xl font-semibold">{reports?.returns.refunded ?? '—'}</p></CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Returns rejected</CardTitle></CardHeader>
                <CardContent><p className="text-2xl font-semibold">{reports?.returns.rejected ?? '—'}</p></CardContent>
              </Card>
            </div>

            {(reports?.daily?.length ?? 0) > 0 ? (
              <Card className="mt-4">
                <CardHeader><CardTitle className="text-base">Daily volume</CardTitle></CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="py-2 pr-4">Date</th>
                          <th className="py-2 pr-4">Orders</th>
                          <th className="py-2">Revenue</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reports!.daily.slice(-14).map((d) => (
                          <tr key={d.date} className="border-b">
                            <td className="py-2 pr-4">{d.date}</td>
                            <td className="py-2 pr-4">{d.orders}</td>
                            <td className="py-2">{formatCurrency(d.revenue)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </section>
        </>
      )}
    </>
  );
}

function BreakdownCard({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ key: string; label: string; count: number; revenue: string }>;
}) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>
        {rows.length ? (
          <ul className="space-y-2 text-sm">
            {rows.map((r) => (
              <li key={r.key} className="flex items-center justify-between gap-3">
                <span className="capitalize">{r.label.replace(/_/g, ' ')}</span>
                <span className="text-muted-foreground">
                  {r.count} · {formatCurrency(r.revenue)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No data</p>
        )}
      </CardContent>
    </Card>
  );
}
