'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { aiApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

const MODULES = ['', 'seo', 'product', 'media', 'marketing', 'support'];

export default function PromptLibraryPage() {
  const qc = useQueryClient();
  const [moduleFilter, setModuleFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    slug: '',
    name: '',
    module: 'product',
    description: '',
    systemPrompt: 'Return valid JSON only.',
    userPromptTemplate: '',
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.ai.prompts(moduleFilter || undefined),
    queryFn: async () => {
      const res = await aiApi.prompts(moduleFilter ? { module: moduleFilter } : undefined);
      return (res.data as Array<{
        id: string;
        slug: string;
        name: string;
        module: string;
        status: string;
        description: string | null;
      }>) ?? [];
    },
  });

  const createMut = useMutation({
    mutationFn: () => aiApi.createPrompt(form),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['ai', 'prompts'] });
      setShowCreate(false);
      setForm({
        slug: '',
        name: '',
        module: 'product',
        description: '',
        systemPrompt: 'Return valid JSON only.',
        userPromptTemplate: '',
      });
    },
  });

  return (
    <>
      <PageHeader
        title="Prompt Library"
        description="Versioned prompts — draft, test, promote, rollback without deploys"
        actions={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href="/ai">AI Platform</Link>
            </Button>
            <Button onClick={() => setShowCreate((v) => !v)}>New prompt</Button>
          </div>
        }
      />

      <div className="mb-4 flex gap-2">
        <select
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
        >
          {MODULES.map((m) => (
            <option key={m || 'all'} value={m}>{m ? m : 'All modules'}</option>
          ))}
        </select>
      </div>

      {showCreate ? (
        <Card className="mb-6">
          <CardHeader><CardTitle>Create prompt template</CardTitle></CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            <input className="h-10 rounded-md border px-3 text-sm" placeholder="slug e.g. product.faq" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
            <input className="h-10 rounded-md border px-3 text-sm" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className="h-10 rounded-md border px-3 text-sm" placeholder="Module" value={form.module} onChange={(e) => setForm({ ...form, module: e.target.value })} />
            <input className="h-10 rounded-md border px-3 text-sm md:col-span-2" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <textarea className="min-h-[80px] rounded-md border p-3 text-sm md:col-span-2" placeholder="System prompt" value={form.systemPrompt} onChange={(e) => setForm({ ...form, systemPrompt: e.target.value })} />
            <textarea className="min-h-[120px] rounded-md border p-3 text-sm md:col-span-2" placeholder="User template with {{variables}}" value={form.userPromptTemplate} onChange={(e) => setForm({ ...form, userPromptTemplate: e.target.value })} />
            <Button disabled={createMut.isPending} onClick={() => createMut.mutate()}>Save draft v1</Button>
          </CardContent>
        </Card>
      ) : null}

      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : isLoading ? (
        <p className="text-sm text-muted-foreground">Loading prompts…</p>
      ) : (
        <Card>
          <CardContent className="pt-6">
            {(data ?? []).length ? (
              <ul className="divide-y">
                {data!.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0">
                    <div>
                      <Link href={`/ai/prompts/${p.slug}`} className="font-medium text-primary hover:underline">
                        {p.name}
                      </Link>
                      <p className="text-sm text-muted-foreground">{p.slug} · {p.module}</p>
                      {p.description ? <p className="text-sm text-muted-foreground">{p.description}</p> : null}
                    </div>
                    <StatusBadge status={p.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No prompts yet.</p>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}
