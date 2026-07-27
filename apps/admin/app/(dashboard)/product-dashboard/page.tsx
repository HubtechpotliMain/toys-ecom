'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Box,
  FileUp,
  FolderTree,
  Layers,
  LibraryBig,
  Package,
  Search,
  Sparkles,
  Store,
  Boxes,
  Wand2,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { PageHeader } from '@/components/page-header';
import { StatsCard } from '@/components/stats-card';
import { ErrorState } from '@/components/error-state';
import { usePlmDashboard, usePlmReadinessDashboard, usePlmSearch } from '@/lib/hooks/use-plm';
import { getQueryErrorMessage } from '@/lib/api-client';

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

export default function ProductDashboardPage() {
  const router = useRouter();
  const [searchQ, setSearchQ] = useState('');
  const [submittedQ, setSubmittedQ] = useState('');

  const { data, isLoading, isError, error, refetch, isFetching } = usePlmDashboard();
  const {
    data: readiness,
    isLoading: readinessLoading,
    isError: readinessError,
    refetch: refetchReadiness,
  } = usePlmReadinessDashboard();

  const searchEnabled = submittedQ.trim().length >= 1;
  const { data: searchResult, isFetching: searchFetching } = usePlmSearch(
    { q: submittedQ.trim(), limit: 12, page: 1 },
    searchEnabled,
  );

  const kpis = data?.kpis;

  const onSearch = () => {
    const q = searchQ.trim();
    setSubmittedQ(q);
    if (q.length >= 2) {
      // Keep results on dashboard; deep link available via View all
    }
  };

  const searchItems = useMemo(() => searchResult?.data ?? [], [searchResult]);

  if (isError) {
    return (
      <>
        <PageHeader title="Product Dashboard" description="Monitor product lifecycle and health" />
        <ErrorState
          message={getQueryErrorMessage(error)}
          onRetry={() => {
            void refetch();
            void refetchReadiness();
          }}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Product Dashboard" description="Enterprise product lifecycle overview" />

      <div className="mb-6 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <KpiLink href="/products">
          <StatsCard title="Total products" value={kpis?.totalProducts ?? '—'} icon={Package} loading={isLoading} />
        </KpiLink>
        <KpiLink href="/products?status=published">
          <StatsCard title="Active products" value={kpis?.activeProducts ?? '—'} icon={Package} loading={isLoading} />
        </KpiLink>
        <KpiLink href="/products?status=draft">
          <StatsCard title="Draft" value={kpis?.draftProducts ?? '—'} icon={Layers} loading={isLoading} />
        </KpiLink>
        <KpiLink href="/products?status=pending_approval">
          <StatsCard title="Pending approval" value={kpis?.pendingApproval ?? '—'} icon={Box} loading={isLoading} />
        </KpiLink>
      </div>

      <div className="mb-6 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <KpiLink href="/products?status=changes_requested">
          <StatsCard title="Rejected / changes" value={kpis?.rejectedProducts ?? '—'} icon={Box} loading={isLoading} />
        </KpiLink>
        <KpiLink href="/products?status=archived">
          <StatsCard title="Archived" value={kpis?.archivedProducts ?? '—'} icon={LibraryBig} loading={isLoading} />
        </KpiLink>
        <KpiLink href="/inventory?outOfStock=1">
          <StatsCard title="Out of stock" value={kpis?.outOfStockProducts ?? '—'} icon={Box} loading={isLoading} />
        </KpiLink>
        <KpiLink href="/inventory?lowStock=1">
          <StatsCard title="Low stock" value={kpis?.lowStockProducts ?? '—'} icon={LibraryBig} loading={isLoading} />
        </KpiLink>
      </div>

      <div className="mb-6 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <KpiLink href="/categories">
          <StatsCard title="Categories" value={kpis?.categoriesCount ?? '—'} icon={FolderTree} loading={isLoading} />
        </KpiLink>
        <KpiLink href="/brands">
          <StatsCard title="Brands" value={kpis?.brandsCount ?? '—'} icon={Store} loading={isLoading} />
        </KpiLink>
        <KpiLink href="/collections">
          <StatsCard title="Collections" value={kpis?.collectionsCount ?? '—'} icon={Boxes} loading={isLoading} />
        </KpiLink>
        <KpiLink href="/products?status=published">
          <StatsCard title="Published" value={kpis?.publishedProducts ?? '—'} icon={Package} loading={isLoading} />
        </KpiLink>
      </div>

      <div className="mb-6 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <StatsCard
          title="Ready to publish"
          value={readiness?.readyToPublish ?? (readinessError ? '—' : '—')}
          icon={Package}
          loading={readinessLoading}
        />
        <StatsCard title="Blocked" value={readiness?.blocked ?? '—'} icon={Box} loading={readinessLoading} />
        <StatsCard
          title="Needs improvement"
          value={readiness?.needsImprovement ?? '—'}
          icon={Sparkles}
          loading={readinessLoading}
        />
        <StatsCard title="Missing SEO" value={kpis?.missingSeo ?? '—'} icon={Sparkles} loading={isLoading} />
      </div>

      {readinessError ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Readiness metrics unavailable.{' '}
          <button type="button" className="underline" onClick={() => void refetchReadiness()}>
            Retry
          </button>
        </p>
      ) : null}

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
          <Button variant="outline" asChild>
            <Link href="/bulk-ai-seo">
              <Wand2 className="mr-2 h-4 w-4" />
              Bulk AI SEO
            </Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-lg">Global product search</CardTitle>
          <Button variant="ghost" asChild>
            <Link href={submittedQ ? `/products?q=${encodeURIComponent(submittedQ)}` : '/products'}>
              View all
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search by name, slug, SKU, barcode, brand…"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onSearch();
                }}
              />
            </div>
            <Button variant="outline" onClick={onSearch} disabled={isFetching || searchFetching}>
              Search
            </Button>
          </div>

          {searchEnabled ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">
                Results{searchFetching ? '…' : ` (${searchResult?.meta?.total ?? searchItems.length})`}
              </p>
              {searchItems.length ? (
                <ul className="divide-y rounded-md border">
                  {searchItems.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                      <div className="min-w-0">
                        <Link href={`/products/${p.id}`} className="font-medium text-primary hover:underline">
                          {p.name}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          /{p.slug}
                          {p.brandName ? ` · ${p.brandName}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                        {p.status}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {searchFetching ? 'Searching…' : 'No products matched.'}
                </p>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => router.push(`/products?q=${encodeURIComponent(submittedQ)}`)}
              >
                Open full product list
              </Button>
            </div>
          ) : data?.recentlyEdited?.length ? (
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
            <p className="text-sm text-muted-foreground">No recent edits yet. Search above or create a product.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
