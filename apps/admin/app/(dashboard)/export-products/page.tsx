'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/page-header';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Input } from '@repo/ui/input';
import { plmApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export default function ExportProductsPage() {
  const [productIds, setProductIds] = useState('');
  const [csv, setCsv] = useState('');

  const { data: jobs } = useQuery({
    queryKey: queryKeys.plm.importExportJobs,
    queryFn: async () => {
      const res = await plmApi.listImportExportJobs();
      return res.data ?? [];
    },
  });

  const exportMut = useMutation({
    mutationFn: async () => {
      const ids = productIds.split(/[\s,]+/).filter(Boolean);
      const res = await plmApi.startExport({ productIds: ids.length ? ids : undefined });
      return res.data as { csv: string };
    },
    onSuccess: (data) => setCsv(data.csv),
  });

  const download = () => {
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `products-export-${Date.now()}.csv`;
    a.click();
  };

  return (
    <>
      <PageHeader title="Export Products" description="Export selected or all products to CSV" />

      <Card className="mb-6 border-white/10 bg-white/5 backdrop-blur-md">
        <CardHeader><CardTitle>Export options</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Product IDs (optional, comma-separated)</label>
            <Input value={productIds} onChange={(e) => setProductIds(e.target.value)} placeholder="Leave empty to export loaded products only" />
          </div>
          <Button onClick={() => exportMut.mutate()} disabled={exportMut.isPending}>
            {exportMut.isPending ? 'Exporting...' : 'Generate export'}
          </Button>
          {csv && (
            <Button variant="outline" onClick={download}>Download CSV</Button>
          )}
        </CardContent>
      </Card>

      <Card className="border-white/10 bg-white/5 backdrop-blur-md">
        <CardHeader><CardTitle>Export history</CardTitle></CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm">
            {(Array.isArray(jobs) ? jobs : []).filter((j: { jobType: string }) => j.jobType === 'export').slice(0, 10).map((j: { id: string; status: string; totalRows: number }) => (
              <li key={j.id}>{j.id.slice(0, 8)}… — {j.status} ({j.totalRows} rows)</li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
