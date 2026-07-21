'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pause, Play, RefreshCw, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { performanceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

type QueueRow = {
  name: string;
  waiting: number;
  active: number;
  failed: number;
  completed: number;
  paused: boolean;
};

type FailedJob = {
  id: string;
  name: string;
  failedReason: string | null;
  timestamp: number | null;
  attemptsMade: number;
  dataPreview: Record<string, unknown>;
};

export default function PerformanceQueuesPage() {
  const qc = useQueryClient();
  const [selectedQueue, setSelectedQueue] = useState<string>('email');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.performance.queues,
    queryFn: async () => {
      const res = await performanceApi.queues();
      return res.data as {
        enabled: boolean;
        totals: { waiting: number; active: number; failed: number; completed: number; paused: number };
        queues: QueueRow[];
      };
    },
    refetchInterval: 15000,
  });

  const activeQueue = data?.queues.some((q) => q.name === selectedQueue)
    ? selectedQueue
    : data?.queues[0]?.name ?? selectedQueue;

  const { data: failedJobs, refetch: refetchFailed } = useQuery({
    queryKey: queryKeys.performance.failedJobs(activeQueue),
    queryFn: async () => {
      const res = await performanceApi.failedJobs(activeQueue, 25);
      return res.data as FailedJob[];
    },
    enabled: Boolean(activeQueue) && (data?.enabled ?? false),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: queryKeys.performance.queues });
    qc.invalidateQueries({ queryKey: queryKeys.performance.dlq() });
    refetchFailed();
  };

  const pause = useMutation({
    mutationFn: (name: string) => performanceApi.pauseQueue(name),
    onSuccess: invalidate,
  });
  const resume = useMutation({
    mutationFn: (name: string) => performanceApi.resumeQueue(name),
    onSuccess: invalidate,
  });
  const retryOne = useMutation({
    mutationFn: ({ name, jobId }: { name: string; jobId: string }) =>
      performanceApi.retryJob(name, jobId),
    onSuccess: invalidate,
  });
  const retryAll = useMutation({
    mutationFn: (name: string) => performanceApi.retryAllFailed(name),
    onSuccess: invalidate,
  });
  const removeJob = useMutation({
    mutationFn: ({ name, jobId }: { name: string; jobId: string }) =>
      performanceApi.removeFailedJob(name, jobId),
    onSuccess: invalidate,
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  const dlqQueue = data?.queues.find((q) => q.name === activeQueue);

  return (
    <>
      <PageHeader
        title="Queue Monitor & DLQ"
        description="Pause/resume workers, inspect dead-letter jobs, retry or purge failures"
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Queues Live', value: data?.enabled ? 'Yes' : 'No' },
          { label: 'Waiting', value: data?.totals?.waiting ?? 0 },
          { label: 'Active', value: data?.totals?.active ?? 0 },
          { label: 'Failed (DLQ)', value: data?.totals?.failed ?? 0 },
          { label: 'Paused', value: data?.totals?.paused ?? 0 },
        ].map((s) => (
          <Card key={s.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">{s.label}</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold">{isLoading ? '—' : s.value}</CardContent>
          </Card>
        ))}
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Background Queues</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-2 pr-4">Name</th>
                  <th className="pb-2 pr-4">Waiting</th>
                  <th className="pb-2 pr-4">Active</th>
                  <th className="pb-2 pr-4">Failed</th>
                  <th className="pb-2 pr-4">Status</th>
                  <th className="pb-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {(data?.queues ?? []).map((q) => (
                  <tr key={q.name} className="border-b">
                    <td className="py-2 pr-4 font-medium">{q.name}</td>
                    <td className="py-2 pr-4">{q.waiting}</td>
                    <td className="py-2 pr-4">{q.active}</td>
                    <td className="py-2 pr-4">{q.failed}</td>
                    <td className="py-2 pr-4">
                      <span className={q.paused ? 'text-amber-600' : 'text-green-600'}>
                        {q.paused ? 'Paused' : 'Running'}
                      </span>
                    </td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-2">
                        {q.paused ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={resume.isPending}
                            onClick={() => resume.mutate(q.name)}
                          >
                            <Play className="mr-1 h-3 w-3" /> Resume
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={pause.isPending}
                            onClick={() => pause.mutate(q.name)}
                          >
                            <Pause className="mr-1 h-3 w-3" /> Pause
                          </Button>
                        )}
                        {q.failed > 0 && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={retryAll.isPending}
                            onClick={() => retryAll.mutate(q.name)}
                          >
                            <RefreshCw className="mr-1 h-3 w-3" /> Retry all
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>
            Dead Letter Queue — {activeQueue}
            {dlqQueue ? ` (${dlqQueue.failed} failed)` : ''}
          </CardTitle>
          {data?.queues?.length ? (
            <select
              className="rounded-md border bg-background px-2 py-1 text-sm"
              value={activeQueue}
              onChange={(e) => setSelectedQueue(e.target.value)}
            >
              {data.queues.map((q) => (
                <option key={q.name} value={q.name}>
                  {q.name} ({q.failed} failed)
                </option>
              ))}
            </select>
          ) : null}
        </CardHeader>
        <CardContent>
          {!data?.enabled && (
            <p className="text-sm text-muted-foreground">Queues disabled (Redis unavailable).</p>
          )}
          {data?.enabled && !failedJobs?.length && (
            <p className="text-sm text-muted-foreground">No failed jobs in this queue.</p>
          )}
          <ul className="space-y-3">
            {(failedJobs ?? []).map((job) => (
              <li key={job.id} className="rounded-lg border p-4 text-sm">
                <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{job.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">#{job.id}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={retryOne.isPending}
                      onClick={() => retryOne.mutate({ name: activeQueue, jobId: job.id })}
                    >
                      Retry
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={removeJob.isPending}
                      onClick={() => removeJob.mutate({ name: activeQueue, jobId: job.id })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                {job.failedReason && (
                  <p className="mb-2 text-destructive">{job.failedReason}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Attempts: {job.attemptsMade}
                  {job.timestamp ? ` · ${new Date(job.timestamp).toLocaleString()}` : ''}
                </p>
                {Object.keys(job.dataPreview).length > 0 && (
                  <pre className="mt-2 overflow-x-auto rounded bg-muted p-2 text-xs">
                    {JSON.stringify(job.dataPreview, null, 2)}
                  </pre>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
