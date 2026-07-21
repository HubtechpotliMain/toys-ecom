'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Activity, FileText, Lock, Shield } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { securityApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const links = [
  { href: '/security/sessions', title: 'User Sessions', desc: 'Device sessions & force logout', icon: Lock },
  { href: '/security/audit', title: 'Audit Logs', desc: 'Security events & classic audit', icon: FileText },
  { href: '/security/permissions', title: 'Permissions & Roles', desc: 'Central permission catalog', icon: Shield },
  { href: '/security/fraud', title: 'Fraud Dashboard', desc: 'Risk signals & resolution', icon: Shield },
  { href: '/security/threats', title: 'Threat Detection', desc: 'Alerts & failed-login spikes', icon: Activity },
  { href: '/security/compliance', title: 'Compliance Center', desc: 'Consent, GDPR & DPDP requests', icon: FileText },
  { href: '/security/pen-test', title: 'Pen Test / OWASP', desc: 'Checklist & alert tests', icon: Shield },
];

export default function SecurityHubPage() {
  const { data, isError, refetch, isLoading } = useQuery({
    queryKey: queryKeys.security.overview,
    queryFn: async () => {
      const res = await securityApi.overview();
      return res.data as {
        events24h: number;
        openFraudSignals: number;
        openThreats: number;
        pendingDataRequests: number;
        pipeline: string[];
      };
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Security Hub" description="Enterprise Security & Compliance Platform" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Security Hub"
        description="Policy-driven authz, audit, fraud, and compliance — independent of business modules"
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Events (24h)</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{isLoading ? '—' : data?.events24h ?? 0}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Open Fraud</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{isLoading ? '—' : data?.openFraudSignals ?? 0}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Open Threats</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{isLoading ? '—' : data?.openThreats ?? 0}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pending DSAR</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{isLoading ? '—' : data?.pendingDataRequests ?? 0}</CardContent>
        </Card>
      </div>

      {data?.pipeline?.length ? (
        <p className="mb-6 text-sm text-muted-foreground">
          Pipeline: {data.pipeline.join(' → ')}
        </p>
      ) : null}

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
