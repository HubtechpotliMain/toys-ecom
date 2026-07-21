'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { aiApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime } from '@/lib/utils';

type AiJobRow = {
  id: string;
  jobType: string;
  status: string;
  module: string;
  feature: string;
  promptSlug: string | null;
  progress: number;
  totalItems: number;
  processedItems: number;
  failedItems: number;
  attempts: number;
  error: string | null;
  createdAt: string;
  completedAt: string | null;
};

export default function AiJobsPage() {
  const jobsQ = useQuery({
    queryKey: queryKeys.ai.jobs({ limit: 50 }),
    queryFn: async () => {
      const res = await aiApi.jobs({ limit: 50 });
      return (res.data as AiJobRow[]) ?? [];
    },
  });

  return (
    <>
      <PageHeader
        title="AI Jobs"
        description="Async AI workloads — gateway completions and bulk prompt runs"
        actions={
          <Link href="/ai" className="text-sm text-primary hover:underline">
            ← AI Platform
          </Link>
        }
      />

      {jobsQ.isError ? (
        <ErrorState onRetry={() => void jobsQ.refetch()} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent jobs</CardTitle>
          </CardHeader>
          <CardContent>
            {(jobsQ.data ?? []).length ? (
              <JobsTable jobs={jobsQ.data!} />
            ) : (
              <p className="text-sm text-muted-foreground">
                No AI jobs yet. Enqueue via API or admin integrations.
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}

function JobsTable({ jobs }: { jobs: AiJobRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th className="py-2 pr-3">Created</th>
            <th className="py-2 pr-3">Type</th>
            <th className="py-2 pr-3">Module</th>
            <th className="py-2 pr-3">Prompt</th>
            <th className="py-2 pr-3">Status</th>
            <th className="py-2 pr-3">Progress</th>
            <th className="py-2 pr-3">Attempts</th>
            <th className="py-2">Error</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <tr key={job.id} className="border-b">
              <td className="py-2 pr-3 whitespace-nowrap">{formatDateTime(job.createdAt)}</td>
              <td className="py-2 pr-3">{job.jobType}</td>
              <td className="py-2 pr-3">{job.module}/{job.feature}</td>
              <td className="py-2 pr-3">{job.promptSlug ?? '—'}</td>
              <td className="py-2 pr-3"><StatusBadge status={job.status} /></td>
              <td className="py-2 pr-3">
                {job.progress}% ({job.processedItems}/{job.totalItems}
                {job.failedItems ? `, ${job.failedItems} failed` : ''})
              </td>
              <td className="py-2 pr-3">{job.attempts}</td>
              <td className="py-2 max-w-[200px] truncate">{job.error ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
