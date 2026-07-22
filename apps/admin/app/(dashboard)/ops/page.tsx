'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Activity, Bell, Boxes, GitBranch, Shield } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { opsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const links = [
  { href: '/ops/deployments', title: 'Deployments', desc: 'Releases & rollback', icon: GitBranch },
  { href: '/ops/health', title: 'Health', desc: 'Aggregate probes', icon: Shield },
  { href: '/ops/backups', title: 'Backups', desc: 'DB · media · verify', icon: Boxes },
  { href: '/ops/incidents', title: 'Incidents', desc: 'Timeline & RCA', icon: Bell },
  { href: '/ops/alerts', title: 'Alerts', desc: 'Firing catalog', icon: Activity },
];

export default function OpsHubPage() {
  const { data, isError, error, refetch, isLoading } = useQuery({
    queryKey: queryKeys.ops.dashboard,
    queryFn: async () => {
      const res = await opsApi.dashboard();
      return res.data as {
        slo: { availabilityPct: number; rollbackMinutes: number; concurrentUsers: number };
        openIncidents: number;
        firingAlerts: number;
        lastDeploy: { service: string; status: string; environment: string } | null;
        lastBackup: { type: string; status: string; verified: boolean } | null;
        health: { status: string } | null;
        pipeline: string[];
      };
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Ops Hub" description="Enterprise Production & Platform Operations" />
        <ErrorState error={error} onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Ops Hub"
        description="Automated deploy · monitor · backup · recover — independent of business modules"
      />
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">SLO availability</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {isLoading ? '—' : `${data?.slo?.availabilityPct ?? 99.9}%`}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Health</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold capitalize">
            {isLoading ? '—' : data?.health?.status ?? '—'}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Open incidents</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {isLoading ? '—' : data?.openIncidents ?? 0}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Firing alerts</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {isLoading ? '—' : data?.firingAlerts ?? 0}
          </CardContent>
        </Card>
      </div>
      {data?.pipeline?.length ? (
        <p className="mb-6 text-sm text-muted-foreground">Pipeline: {data.pipeline.join(' → ')}</p>
      ) : null}
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Last deploy</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {data?.lastDeploy
              ? `${data.lastDeploy.service} · ${data.lastDeploy.environment} · ${data.lastDeploy.status}`
              : 'No deployments recorded'}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Last backup</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {data?.lastBackup
              ? `${data.lastBackup.type} · ${data.lastBackup.status} · ${data.lastBackup.verified ? 'verified' : 'unverified'}`
              : 'No backups recorded'}
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
