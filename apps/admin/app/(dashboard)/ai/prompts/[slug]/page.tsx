'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { aiApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

type Version = {
  id: string;
  version: number;
  status: string;
  systemPrompt: string;
  userPromptTemplate: string;
  variables: string[] | unknown;
  temperature: string;
  maxTokens: number | null;
  model: string | null;
  provider: string | null;
  notes: string | null;
};

export default function PromptDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = decodeURIComponent(params.slug);
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [varJson, setVarJson] = useState('{\n  "productName": "Wooden Train Set",\n  "slug": "wooden-train",\n  "fields": "meta_title"\n}');
  const [testResult, setTestResult] = useState<string | null>(null);
  const [compareResult, setCompareResult] = useState<string | null>(null);
  const [compareFrom, setCompareFrom] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.ai.promptDetail(slug),
    queryFn: async () => {
      const res = await aiApi.promptDetail(slug);
      return res.data as {
        template: { id: string; slug: string; name: string; module: string; description: string | null };
        versions: Version[];
        production: Version | null;
        variables: string[];
      };
    },
  });

  const selected = useMemo(
    () => data?.versions.find((v) => v.id === selectedId) ?? data?.versions[0] ?? null,
    [data, selectedId],
  );

  const invalidate = () => void qc.invalidateQueries({ queryKey: queryKeys.ai.promptDetail(slug) });

  const createVersion = useMutation({
    mutationFn: () => aiApi.createVersion(slug, { fromVersionId: selected?.id }),
    onSuccess: invalidate,
  });

  const promoteTesting = useMutation({
    mutationFn: (id: string) => aiApi.promoteVersion(slug, id, 'testing'),
    onSuccess: invalidate,
  });

  const promoteProduction = useMutation({
    mutationFn: (id: string) => aiApi.promoteVersion(slug, id, 'production'),
    onSuccess: invalidate,
  });

  const rollback = useMutation({
    mutationFn: (id: string) => aiApi.rollbackVersion(slug, id),
    onSuccess: invalidate,
  });

  const testRun = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error('No version');
      const variables = JSON.parse(varJson) as Record<string, string>;
      const res = await aiApi.testVersion(slug, selected.id, variables);
      return res.data;
    },
    onSuccess: (payload) => setTestResult(JSON.stringify(payload, null, 2)),
  });

  const compare = useMutation({
    mutationFn: async () => {
      if (!selected || !compareFrom) throw new Error('Select versions');
      const res = await aiApi.compareVersions(slug, compareFrom, selected.id);
      return res.data;
    },
    onSuccess: (payload) => setCompareResult(JSON.stringify(payload, null, 2)),
  });

  const saveDraft = useMutation({
    mutationFn: async () => {
      if (!selected || selected.status !== 'draft') throw new Error('Only drafts editable');
      const systemEl = document.getElementById('system-prompt') as HTMLTextAreaElement | null;
      const userEl = document.getElementById('user-prompt') as HTMLTextAreaElement | null;
      return aiApi.updateVersion(slug, selected.id, {
        systemPrompt: systemEl?.value,
        userPromptTemplate: userEl?.value,
      });
    },
    onSuccess: invalidate,
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;
  if (isLoading || !data) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const requiredVars = Array.isArray(data.variables) ? data.variables : [];

  return (
    <>
      <PageHeader
        title={data.template.name}
        description={`${data.template.slug} · ${data.template.module}`}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" asChild><Link href="/ai/prompts">Library</Link></Button>
            <Button variant="outline" onClick={() => createVersion.mutate()} disabled={createVersion.isPending}>
              New version
            </Button>
          </div>
        }
      />

      {requiredVars.length ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Production variables: {requiredVars.map((v) => `{{${v}}}`).join(', ')}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle className="text-base">Versions</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {data.versions.map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm ${selected?.id === v.id ? 'border-primary bg-muted/50' : ''}`}
                    onClick={() => setSelectedId(v.id)}
                  >
                    <span>v{v.version}</span>
                    <StatusBadge status={v.status} />
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          {selected ? (
            <>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-base">v{selected.version} · {selected.status}</CardTitle>
                  <div className="flex flex-wrap gap-2">
                    {selected.status === 'draft' ? (
                      <Button size="sm" variant="outline" onClick={() => saveDraft.mutate()} disabled={saveDraft.isPending}>Save</Button>
                    ) : null}
                    {['draft', 'testing'].includes(selected.status) ? (
                      <Button size="sm" variant="outline" onClick={() => promoteTesting.mutate(selected.id)}>→ Testing</Button>
                    ) : null}
                    {selected.status !== 'production' ? (
                      <Button size="sm" onClick={() => promoteProduction.mutate(selected.id)}>→ Production</Button>
                    ) : null}
                    {selected.status !== 'production' ? (
                      <Button size="sm" variant="destructive" onClick={() => rollback.mutate(selected.id)}>Rollback</Button>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent className="grid gap-3">
                  <label className="text-sm font-medium">System prompt</label>
                  <textarea id="system-prompt" className="min-h-[80px] w-full rounded-md border p-3 font-mono text-xs" defaultValue={selected.systemPrompt} readOnly={selected.status !== 'draft'} />
                  <label className="text-sm font-medium">User template</label>
                  <textarea id="user-prompt" className="min-h-[160px] w-full rounded-md border p-3 font-mono text-xs" defaultValue={selected.userPromptTemplate} readOnly={selected.status !== 'draft'} />
                  <p className="text-xs text-muted-foreground">Model: {selected.model ?? 'default'} · Provider: {selected.provider ?? 'default'} · Temp: {selected.temperature}</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle className="text-base">Test version</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <textarea className="min-h-[120px] w-full rounded-md border p-3 font-mono text-xs" value={varJson} onChange={(e) => setVarJson(e.target.value)} />
                  <Button onClick={() => testRun.mutate()} disabled={testRun.isPending}>Run test (via Gateway)</Button>
                  {testResult ? <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 text-xs">{testResult}</pre> : null}
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle className="text-base">Compare versions</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <select className="h-10 w-full rounded-md border px-3 text-sm" value={compareFrom} onChange={(e) => setCompareFrom(e.target.value)}>
                    <option value="">From version…</option>
                    {data.versions.filter((v) => v.id !== selected.id).map((v) => (
                      <option key={v.id} value={v.id}>v{v.version} ({v.status})</option>
                    ))}
                  </select>
                  <Button variant="outline" onClick={() => compare.mutate()} disabled={!compareFrom || compare.isPending}>
                    Compare to v{selected.version}
                  </Button>
                  {compareResult ? <pre className="max-h-48 overflow-auto rounded-md bg-muted p-3 text-xs">{compareResult}</pre> : null}
                </CardContent>
              </Card>
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}
