'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { plmApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';

/** Only expose bulk ops that the API actually implements. */
const OPERATIONS = [
  { value: 'publish', label: 'Publish' },
  { value: 'archive', label: 'Archive' },
  { value: 'restore', label: 'Restore' },
  { value: 'delete', label: 'Delete' },
  { value: 'status_change', label: 'Status change' },
  { value: 'category', label: 'Assign category' },
  { value: 'brand', label: 'Assign brand' },
  { value: 'export_csv', label: 'Export CSV' },
] as const;

type BulkJob = {
  id: string;
  status: string;
  operation?: string;
  totalItems?: number;
  processedItems?: number;
  failedItems?: number;
  reportUrl?: string;
};

export default function BulkOperationsPage() {
  const [operation, setOperation] = useState<string>('publish');
  const [productIds, setProductIds] = useState('');
  const [status, setStatus] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [jobId, setJobId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const start = useMutation({
    mutationFn: async () => {
      const ids = productIds.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
      const params: Record<string, unknown> = {};
      if (operation === 'status_change') params.status = status;
      if (operation === 'category') params.categoryId = categoryId;
      if (operation === 'brand') params.brandId = brandId;
      const res = await plmApi.startBulk({ operation, productIds: ids, params });
      return res.data as BulkJob;
    },
    onSuccess: (data) => {
      setActionError(null);
      if (data?.id) setJobId(data.id);
    },
    onError: (err) => setActionError(getQueryErrorMessage(err)),
  });

  const { data: job, isFetching } = useQuery({
    queryKey: queryKeys.plm.bulk(jobId ?? undefined),
    enabled: Boolean(jobId),
    queryFn: async () => {
      const res = await plmApi.getBulk(jobId!);
      return res.data as BulkJob;
    },
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      if (!s) return 2000;
      if (['completed', 'failed', 'partial_fail', 'PARTIAL_FAIL', 'COMPLETED', 'FAILED'].includes(s)) {
        return false;
      }
      return 2000;
    },
  });

  const { data: report } = useQuery({
    queryKey: [...queryKeys.plm.bulk(jobId ?? undefined), 'report'],
    enabled: Boolean(jobId) && Boolean(job?.status) && /complete|fail/i.test(job?.status ?? ''),
    queryFn: async () => {
      const res = await plmApi.bulkReport(jobId!);
      return res.data;
    },
  });

  useEffect(() => {
    if (job?.status && /complete|fail/i.test(job.status)) {
      // stop polling handled by refetchInterval
    }
  }, [job?.status]);

  return (
    <>
      <PageHeader title="Bulk Operations" description="Run governance actions across many products with live job status" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Start bulk job</CardTitle>
          </CardHeader>
          <CardContent className="grid max-w-xl gap-3">
            <select
              className="rounded-md border bg-background px-3 py-2 text-sm"
              value={operation}
              onChange={(e) => setOperation(e.target.value)}
            >
              {OPERATIONS.map((op) => (
                <option key={op.value} value={op.value}>
                  {op.label}
                </option>
              ))}
            </select>
            {operation === 'status_change' ? (
              <Input value={status} onChange={(e) => setStatus(e.target.value)} placeholder="New status (e.g. draft)" />
            ) : null}
            {operation === 'category' ? (
              <Input value={categoryId} onChange={(e) => setCategoryId(e.target.value)} placeholder="Category UUID" />
            ) : null}
            {operation === 'brand' ? (
              <Input value={brandId} onChange={(e) => setBrandId(e.target.value)} placeholder="Brand UUID" />
            ) : null}
            <textarea
              className="min-h-28 rounded-md border bg-background px-3 py-2 text-sm"
              value={productIds}
              onChange={(e) => setProductIds(e.target.value)}
              placeholder="Product IDs (comma or newline separated)"
            />
            <Button onClick={() => start.mutate()} disabled={start.isPending || !productIds.trim()}>
              {start.isPending ? 'Starting…' : 'Start bulk operation'}
            </Button>
            {actionError ? <p className="text-sm text-destructive">{actionError}</p> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">Job status</CardTitle>
            {job?.status ? <Badge variant="outline">{job.status}</Badge> : null}
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {!jobId ? (
              <p className="text-muted-foreground">Start a job to track progress here.</p>
            ) : (
              <>
                <p>
                  Job ID: <code className="text-xs">{jobId}</code>
                  {isFetching ? ' · refreshing…' : ''}
                </p>
                <p>
                  Processed: {job?.processedItems ?? 0}
                  {job?.totalItems != null ? ` / ${job.totalItems}` : ''}
                  {job?.failedItems != null ? ` · Failed: ${job.failedItems}` : ''}
                </p>
                {report ? (
                  <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 text-xs">
                    {JSON.stringify(report, null, 2)}
                  </pre>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
