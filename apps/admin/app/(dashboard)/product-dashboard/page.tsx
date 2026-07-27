'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Box, FileUp, Layers, LibraryBig, Package, Search, Sparkles, Wand2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { PageHeader } from '@/components/page-header';
import { StatsCard } from '@/components/stats-card';
import { ErrorState } from '@/components/error-state';
import { queryKeys } from '@/lib/query-keys';
import { apiClient } from '@/lib/api-client';
import { plmApi } from '@/lib/api';

interface PlmDashboardResponse {
  kpis: {
    totalProducts: number;
    draftProducts: number;
    publishedProducts: number;
    pendingApproval: number;
    archivedProducts: number;
    lowStockProducts: number;
    outOfStockProducts: number;
    missingSeo: number;
    missingImages: number;
    missingVariants: number;
    missingPricing: number;
  };
  recentlyEdited: Array<{ id: string; name: string; slug: string; status: string; updatedAt: string }>;
  createdPerMonth: Array<{ key: string; value: number }>;
  statusDistribution: Array<{ key: string; value: number }>;
  inventoryStatus: Array<{ key: string; value: number }>;
  categoryDistribution: Array<{ key: string; value: number }>;
  brandDistribution: Array<{ key: string; value: number }>;
}

export default function ProductDashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['plm', 'dashboard'],
    queryFn: async () => {
      const res = await apiClient.get<PlmDashboardResponse>('/plm/dashboard');
      return res.data!;
    },
    staleTime: 30_000,
    retry: 2,
  });

  const { data: readiness } = useQuery({
    queryKey: ['plm', 'readiness-dashboard'],
    queryFn: async () => {
      const res = await plmApi.readinessDashboard();
      return res.data as { readyToPublish: number; blocked: number; needsImprovement: number; topMissing: Array<{ key: string; count: number }> };
    },
    staleTime: 60_000, // cache for 1 min — this query is expensive
    retry: 1,
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Product Dashboard" description="Monitor product lifecycle and health" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Product Dashboard" description="Enterprise product lifecycle overview" />

      <div className="mb-6 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <StatsCard title="Total products" value={data?.kpis.totalProducts ?? '—'} icon={Package} loading={isLoading} />
        <StatsCard title="Draft" value={data?.kpis.draftProducts ?? '—'} icon={Layers} loading={isLoading} />
        <StatsCard title="Pending approval" value={data?.kpis.pendingApproval ?? '—'} icon={Box} loading={isLoading} />
        <StatsCard title="Published" value={data?.kpis.publishedProducts ?? '—'} icon={Package} loading={isLoading} />
      </div>

      <div className="mb-6 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <StatsCard title="Ready to publish" value={readiness?.readyToPublish ?? '—'} icon={Package} loading={isLoading} />
        <StatsCard title="Blocked" value={readiness?.blocked ?? '—'} icon={Box} loading={isLoading} />
        <StatsCard title="Needs improvement" value={readiness?.needsImprovement ?? '—'} icon={Sparkles} loading={isLoading} />
        <StatsCard title="Low stock products" value={data?.kpis.lowStockProducts ?? '—'} icon={LibraryBig} loading={isLoading} />
      </div>

      <div className="mb-6 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <StatsCard title="Missing SEO" value={data?.kpis.missingSeo ?? '—'} icon={Sparkles} loading={isLoading} />
        <StatsCard title="Missing images" value={data?.kpis.missingImages ?? '—'} icon={LibraryBig} loading={isLoading} />
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-lg">Quick actions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/products/new">Create product</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/media">Media library</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/inventory">Inventory</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/approval-queue">Approval queue</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/bulk-operations">Bulk operations</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/seo">Bulk SEO</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/product-analytics">Product analytics</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/validation-dashboard">Validation</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/import-products">
              <FileUp className="mr-2 h-4 w-4" />
              Import products
            </Link>
          </Button>
          <Button variant="outline" disabled>
            <Wand2 className="mr-2 h-4 w-4" />
            Bulk AI SEO
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-lg">Global product search</CardTitle>
          <Button variant="ghost" asChild>
            <Link href="/products">View all</Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder="Search by name, slug, SKU, barcode…" disabled />
            </div>
            <Button variant="outline" disabled>
              Search
            </Button>
          </div>

          {data?.recentlyEdited?.length ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">Recently edited</p>
              <ul className="divide-y rounded-md border">
                {data.recentlyEdited.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <div className="min-w-0">
                      <Link href={`/products/${p.id}`} className="font-medium text-primary hover:underline">
                        {p.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">/{p.slug}</p>
                    </div>
                    <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                      {p.status}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No recent edits yet.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}

