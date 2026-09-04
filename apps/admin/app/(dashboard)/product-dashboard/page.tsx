'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import {
  Box,
  FileUp,
  FolderTree,
  LibraryBig,
  Package,
  Plus,
  Sparkles,
  Store,
  Boxes,
  Tag,
  Wand2,
  Shield,
  Layers,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { SimpleBarChart, SimplePieChart } from '@repo/ui/charts';
import { SoftStatCard } from '@/components/soft-stat-card';
import { QuickActionTile } from '@/components/quick-action-tile';
import { ErrorState } from '@/components/error-state';
import { WidgetErrorBoundary } from '@/components/widgets/widget-error-boundary';
import { usePlmDashboard, usePlmReadinessDashboard } from '@/lib/hooks/use-plm';
import { useAdminAuthStore } from '@/lib/auth-store';
import { useQuery } from '@tanstack/react-query';
import { getCurrentAdmin } from '@/lib/auth';
import { queryKeys } from '@/lib/query-keys';

function KpiLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className="block transition-opacity hover:opacity-90">
      {children}
    </Link>
  );
}

function greetingForHour(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const QUICK_ACTIONS = [
  { href: '/products/new', label: 'Add Product', icon: Plus },
  { href: '/brands/new', label: 'Add Brand', icon: Tag },
  { href: '/categories/new', label: 'Add Category', icon: FolderTree },
  { href: '/media', label: 'Media library', icon: LibraryBig },
  { href: '/inventory', label: 'Inventory', icon: Boxes },
  { href: '/approval-queue', label: 'Approval queue', icon: Shield },
  { href: '/import-products', label: 'Import products', icon: FileUp },
  { href: '/bulk-ai-seo', label: 'Bulk AI SEO', icon: Wand2 },
] as const;

export default function ProductDashboardPage() {
  const cachedProfile = useAdminAuthStore((s) => s.profile);
  const { data: admin } = useQuery({
    queryKey: queryKeys.auth.me,
    queryFn: getCurrentAdmin,
    staleTime: 60_000,
  });
  const profile = admin ?? cachedProfile;
  const firstName = profile?.firstName ?? 'there';

  const greeting = useMemo(() => greetingForHour(new Date().getHours()), []);

  const { data, isLoading, isError, refetch } = usePlmDashboard();
  const {
    data: readiness,
    isLoading: readinessLoading,
    isError: readinessError,
    refetch: refetchReadiness,
  } = usePlmReadinessDashboard();

  const kpis = data?.kpis;

  const statusChart = useMemo(
    () =>
      (data?.statusDistribution ?? []).map((p) => ({
        name: p.key,
        value: p.value,
      })),
    [data?.statusDistribution],
  );

  const inventoryChart = useMemo(
    () =>
      (data?.inventoryStatus ?? []).map((p) => ({
        name: p.key,
        value: p.value,
      })),
    [data?.inventoryStatus],
  );

  const createdChart = useMemo(
    () =>
      (data?.createdPerMonth ?? []).map((p) => ({
        month: p.key,
        products: p.value,
      })),
    [data?.createdPerMonth],
  );

  const brandChart = useMemo(
    () =>
      (data?.brandDistribution ?? []).slice(0, 6).map((p) => ({
        name: p.key,
        value: p.value,
      })),
    [data?.brandDistribution],
  );

  return (
    <>
      {/* The page name is already in the topbar breadcrumb — repeating it here
          just pushed the greeting down the page. */}
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          {greeting}, {firstName}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">Enterprise product overview</p>
      </div>

      <WidgetErrorBoundary name="Product KPIs" onReset={() => void refetch()}>
        {isError ? (
          <div className="mb-8">
            <ErrorState onRetry={() => void refetch()} />
          </div>
        ) : (
          <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiLink href="/products">
              <SoftStatCard
                title="Products"
                value={kpis?.totalProducts ?? '—'}
                icon={Package}
                loading={isLoading}
              />
            </KpiLink>
            <KpiLink href="/categories">
              <SoftStatCard
                title="Categories"
                value={kpis?.categoriesCount ?? '—'}
                icon={FolderTree}
                loading={isLoading}
              />
            </KpiLink>
            <KpiLink href="/brands">
              <SoftStatCard
                title="Brands"
                value={kpis?.brandsCount ?? '—'}
                icon={Store}
                loading={isLoading}
              />
            </KpiLink>
            <KpiLink href="/inventory">
              <SoftStatCard
                title="Inventory"
                value={kpis?.lowStockProducts ?? '—'}
                description={
                  kpis
                    ? `${kpis.outOfStockProducts ?? 0} out of stock · ${kpis.lowStockProducts ?? 0} low`
                    : undefined
                }
                icon={Boxes}
                loading={isLoading}
              />
            </KpiLink>
          </div>
        )}
      </WidgetErrorBoundary>

      {!isError && (
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiLink href="/products?status=published">
            <SoftStatCard
              title="Active"
              value={kpis?.activeProducts ?? '—'}
              icon={Package}
              loading={isLoading}
            />
          </KpiLink>
          <KpiLink href="/products?status=draft">
            <SoftStatCard
              title="Draft"
              value={kpis?.draftProducts ?? '—'}
              icon={Layers}
              loading={isLoading}
            />
          </KpiLink>
          <SoftStatCard
            title="Ready to publish"
            value={readiness?.readyToPublish ?? '—'}
            icon={Sparkles}
            loading={readinessLoading}
          />
          <SoftStatCard
            title="Missing SEO"
            value={kpis?.missingSeo ?? '—'}
            icon={Box}
            loading={isLoading}
          />
        </div>
      )}

      {readinessError ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Readiness metrics unavailable.{' '}
          <button type="button" className="underline" onClick={() => void refetchReadiness()}>
            Retry
          </button>
        </p>
      ) : null}

      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Products created</CardTitle>
          </CardHeader>
          <CardContent>
            {createdChart.length ? (
              <SimpleBarChart data={createdChart} dataKey="products" xKey="month" />
            ) : (
              <p className="py-12 text-center text-sm text-muted-foreground">No series data yet</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Status distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {statusChart.length ? (
              <SimplePieChart data={statusChart} />
            ) : (
              <p className="py-12 text-center text-sm text-muted-foreground">No status data yet</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Inventory</CardTitle>
          </CardHeader>
          <CardContent>
            {inventoryChart.length ? (
              <SimplePieChart data={inventoryChart} />
            ) : (
              <p className="py-12 text-center text-sm text-muted-foreground">No inventory data yet</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Top brands</CardTitle>
          </CardHeader>
          <CardContent>
            {brandChart.length ? (
              <SimpleBarChart data={brandChart} dataKey="value" xKey="name" />
            ) : (
              <p className="py-12 text-center text-sm text-muted-foreground">No brand data yet</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-semibold">Recent products</CardTitle>
            <Link href="/products" className="text-sm font-medium text-muted-foreground hover:text-foreground">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {data?.recentlyEdited?.length ? (
              <ul className="divide-y divide-black/[0.04]">
                {data.recentlyEdited.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <Link
                        href={`/products/${p.id}`}
                        className="font-medium text-foreground hover:underline"
                      >
                        {p.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">/{p.slug}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      {p.status}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No recent edits yet. Create a product to get started.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Activity</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3 text-sm">
              <li className="flex justify-between gap-3">
                <span className="text-muted-foreground">Pending approval</span>
                <span className="font-medium">{kpis?.pendingApproval ?? '—'}</span>
              </li>
              <li className="flex justify-between gap-3">
                <span className="text-muted-foreground">Blocked readiness</span>
                <span className="font-medium">{readiness?.blocked ?? '—'}</span>
              </li>
              <li className="flex justify-between gap-3">
                <span className="text-muted-foreground">Needs improvement</span>
                <span className="font-medium">{readiness?.needsImprovement ?? '—'}</span>
              </li>
              <li className="flex justify-between gap-3">
                <span className="text-muted-foreground">Missing SEO</span>
                <span className="font-medium">{kpis?.missingSeo ?? '—'}</span>
              </li>
              <li className="pt-2">
                <Link
                  href="/audit-logs"
                  className="text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                  Open audit logs →
                </Link>
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>

      <section>
        <h2 className="mb-4 text-base font-semibold text-foreground">Quick actions</h2>
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
          {QUICK_ACTIONS.map((action) => (
            <QuickActionTile
              key={action.href}
              href={action.href}
              label={action.label}
              icon={action.icon}
            />
          ))}
        </div>
      </section>
    </>
  );
}
