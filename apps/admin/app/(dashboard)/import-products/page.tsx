'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/page-header';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { plmApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

type Step = 'upload' | 'preview' | 'done';

export default function ImportProductsPage() {
  const [step, setStep] = useState<Step>('upload');
  const [jobId, setJobId] = useState('');
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState<{ validCount: number; errorCount: number; preview: Array<{ row: number; valid: boolean; errors: string[] }> } | null>(null);

  const { data: jobs } = useQuery({
    queryKey: queryKeys.plm.importExportJobs,
    queryFn: async () => {
      const res = await plmApi.listImportExportJobs();
      return res.data ?? [];
    },
  });

  const startMut = useMutation({
    mutationFn: async () => {
      const res = await plmApi.startImport({ content: csv, format: 'csv' });
      return res.data as { id: string };
    },
    onSuccess: async (job) => {
      setJobId(job.id);
      await plmApi.mapImport(job.id, {
        name: 'name', slug: 'slug', description: 'description', short_description: 'short_description',
        base_price: 'base_price', category_id: 'category_id', brand_id: 'brand_id',
        meta_title: 'meta_title', meta_description: 'meta_description',
      });
      const prev = await plmApi.previewImport(job.id);
      setPreview(prev.data as typeof preview);
      setStep('preview');
    },
  });

  const executeMut = useMutation({
    mutationFn: () => plmApi.executeImport(jobId),
    onSuccess: () => setStep('done'),
  });

  return (
    <>
      <PageHeader title="Import Products" description="CSV import with validation and preview" />

      <div className="mb-4">
        <Button variant="outline" onClick={async () => {
          const res = await plmApi.exportTemplate();
          const blob = new Blob([(res.data as { csv: string }).csv], { type: 'text/csv' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'product-import-template.csv';
          a.click();
        }}>
          Download template
        </Button>
      </div>

      {step === 'upload' && (
        <Card className="border-white/10 bg-white/5 backdrop-blur-md">
          <CardHeader><CardTitle>Upload CSV</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <textarea
              className="min-h-[200px] w-full rounded-md border bg-background p-3 font-mono text-sm"
              value={csv}
              onChange={(e) => setCsv(e.target.value)}
              placeholder="Paste CSV content here..."
            />
            <Button onClick={() => startMut.mutate()} disabled={!csv.trim() || startMut.isPending}>
              {startMut.isPending ? 'Validating...' : 'Preview import'}
            </Button>
          </CardContent>
        </Card>
      )}

      {step === 'preview' && preview && (
        <Card className="border-white/10 bg-white/5 backdrop-blur-md">
          <CardHeader><CardTitle>Preview</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm">Valid: {preview.validCount} · Errors: {preview.errorCount}</p>
            <ul className="max-h-64 overflow-auto text-sm">
              {preview.preview.map((row) => (
                <li key={row.row} className={row.valid ? 'text-green-600' : 'text-red-600'}>
                  Row {row.row}: {row.valid ? 'OK' : row.errors.join(', ')}
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <Button onClick={() => executeMut.mutate()} disabled={executeMut.isPending}>Execute import</Button>
              <Button variant="outline" onClick={() => setStep('upload')}>Back</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 'done' && (
        <Card className="border-white/10 bg-white/5 backdrop-blur-md">
          <CardContent className="py-8 text-center">
            <p className="mb-4 text-lg font-medium">Import queued</p>
            <Button onClick={() => { setStep('upload'); setCsv(''); }}>Import another file</Button>
          </CardContent>
        </Card>
      )}

      <Card className="mt-6 border-white/10 bg-white/5 backdrop-blur-md">
        <CardHeader><CardTitle>Import history</CardTitle></CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm">
            {(Array.isArray(jobs) ? jobs : []).filter((j: { jobType: string }) => j.jobType === 'import').slice(0, 10).map((j: { id: string; status: string; processed: number; failed: number }) => (
              <li key={j.id}>{j.id.slice(0, 8)}… — {j.status} ({j.processed} ok, {j.failed} failed)</li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
