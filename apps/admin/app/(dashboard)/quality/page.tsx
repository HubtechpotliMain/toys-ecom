'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Activity, BarChart3, FileText, ListOrdered, Shield } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { qualityApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const links = [
  { href: '/quality/tests', title: 'Test Suites', desc: 'Registry & recent runs', icon: ListOrdered },
  { href: '/quality/coverage', title: 'Coverage', desc: 'Thresholds & snapshots', icon: BarChart3 },
  { href: '/quality/lighthouse', title: 'Lighthouse', desc: 'LHCI scores from staging', icon: Activity },
  { href: '/quality/gates', title: 'Quality Gates', desc: 'Deployment readiness', icon: Shield },
  { href: '/quality/contracts', title: 'Contracts', desc: 'Consumer ↔ provider', icon: FileText },
];

export default function QualityHubPage() {
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.quality.dashboard,
    queryFn: async () => {
      const res = await qualityApi.dashboard();
      return res.data as {
        suitesActive: number;
        runs7d: number;
        failedRuns7d: number;
        openDefects: number;
        passRate: number;
        deploymentReady: boolean;
        latestCoverage: { linesPct: number; passedGate: boolean } | null;
        latestGate: { status: string; score: number | null } | null;
        pipeline: string[];
      };
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Quality Hub" description="Enterprise Quality Engineering Platform" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Quality Hub"
        description="Automated validation — independent of business modules"
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pass rate (7d)</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {isLoading ? '—' : `${data?.passRate ?? 0}%`}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Failed runs</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {isLoading ? '—' : data?.failedRuns7d ?? 0}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Coverage</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {isLoading ? '—' : data?.latestCoverage ? `${data.latestCoverage.linesPct}%` : '—'}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Deploy ready</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold capitalize">
            {isLoading ? '—' : data?.deploymentReady ? 'yes' : 'no'}
          </CardContent>
        </Card>
      </div>

      {data?.pipeline?.length ? (
        <p className="mb-6 text-sm text-muted-foreground">CI: {data.pipeline.join(' → ')}</p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {links.map((link) => (
          <Link key={link.href} href={link.href} className="block transition-opacity hover:opacity-90">
            <Card className="h-full">
              <CardHeader className="flex flex-row items-center gap-3 space-y-0">
                <link.icon className="h-5 w-5 text-muted-foreground" />
                <div>
                  <CardTitle className="text-base">{link.title}</CardTitle>
                  <p className="text-sm font-normal text-muted-foreground">{link.desc}</p>
                </div>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
