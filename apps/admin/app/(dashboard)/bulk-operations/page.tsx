'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { PageHeader } from '@/components/page-header';
import { plmApi } from '@/lib/api';

export default function BulkOperationsPage() {
  const [operation, setOperation] = useState('publish');
  const [productIds, setProductIds] = useState('');
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<unknown>(null);

  const start = useMutation({
    mutationFn: async () => {
      const ids = productIds.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
      const params: Record<string, unknown> = {};
      if (operation === 'status_change') params.status = status;
      const res = await plmApi.startBulk({ operation, productIds: ids, params });
      return res.data;
    },
    onSuccess: (data) => setResult(data),
  });

  return (
    <>
      <PageHeader title="Bulk Operations" description="Run governance actions across many products" />
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Start bulk job</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 max-w-xl">
          <select className="rounded-md border bg-background px-3 py-2 text-sm" value={operation} onChange={(e) => setOperation(e.target.value)}>
            <option value="publish">Publish</option>
            <option value="archive">Archive</option>
            <option value="restore">Restore</option>
            <option value="delete">Delete</option>
            <option value="status_change">Status change</option>
          </select>
          {operation === 'status_change' ? (
            <Input value={status} onChange={(e) => setStatus(e.target.value)} placeholder="New status (e.g. draft)" />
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
          {result ? (
            <pre className="overflow-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(result, null, 2)}</pre>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
