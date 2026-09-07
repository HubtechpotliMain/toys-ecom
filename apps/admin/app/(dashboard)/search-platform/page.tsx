'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { searchPlatformApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@repo/ui/utils';

type Tab = 'dashboard' | 'indexes' | 'synonyms' | 'stop-words' | 'rules';

const TABS: { id: Tab; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'indexes', label: 'Indexes' },
  { id: 'synonyms', label: 'Synonyms' },
  { id: 'stop-words', label: 'Stop Words' },
  { id: 'rules', label: 'Ranking Rules' },
];

const INDEX_NAMES = ['products', 'categories', 'brands', 'collections', 'blogs'];

function DashboardTab() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.searchPlatform.analytics,
    queryFn: async () => {
      const res = await searchPlatformApi.getAnalytics();
      return res.data as {
        summary: { totalSearches: number; zeroResultRate: number; uniqueQueries: number };
        topSearches: Array<{ query: string; searches: number; clicks: number; zeroResults: number }>;
        zeroResultSearches: Array<{ query: string; zeroResults: number }>;
        trending: string[];
        recentLogs: Array<{ query: string; resultCount: number; latencyMs: number | null; createdAt: string }>;
      } | null;
    },
  });

  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (isLoading) return <div className="animate-pulse h-64 rounded-lg bg-muted" />;

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Total Searches (30d)</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold">{data?.summary?.totalSearches ?? 0}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Zero-Result Rate</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold">{data?.summary?.zeroResultRate ?? 0}%</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Unique Queries</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold">{data?.summary?.uniqueQueries ?? 0}</p></CardContent>
        </Card>
      </div>

      {!!data?.topSearches?.length && (
        <Card>
          <CardHeader><CardTitle className="text-base">Top Searches</CardTitle></CardHeader>
          <CardContent>
            <div className="divide-y">
              {data.topSearches.map((row) => (
                <div key={row.query} className="flex items-center justify-between py-2.5">
                  <span className="text-sm font-medium">{row.query}</span>
                  <div className="flex gap-4 text-xs text-muted-foreground">
                    <span>{row.searches} searches</span>
                    <span>{row.clicks} clicks</span>
                    {row.zeroResults > 0 && <span className="text-destructive">{row.zeroResults} zero</span>}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {!!data?.zeroResultSearches?.length && (
        <Card>
          <CardHeader><CardTitle className="text-base">Zero-Result Queries</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {data.zeroResultSearches.map((z) => (
                <Badge key={z.query} variant="outline">{z.query} ({z.zeroResults})</Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function IndexesTab() {
  const qc = useQueryClient();

  const { data: indexes, isLoading, refetch } = useQuery({
    queryKey: queryKeys.searchPlatform.indexStatus,
    queryFn: async () => {
      const res = await searchPlatformApi.getIndexStatus();
      return (res.data ?? []) as Array<{ indexName: string; numberOfDocuments: number; isIndexing: boolean }>;
    },
  });

  const { data: jobs } = useQuery({
    queryKey: queryKeys.searchPlatform.jobs,
    queryFn: async () => {
      const res = await searchPlatformApi.listJobs();
      return (res.data ?? []) as Array<{ id: string; indexName: string; status: string; documentsCount: number; createdAt: string; errorMessage?: string }>;
    },
  });

  const reindexAll = useMutation({
    mutationFn: () => searchPlatformApi.reindexAll(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.indexStatus });
      void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.jobs });
    },
  });

  const reindexOne = useMutation({
    mutationFn: (name: string) => searchPlatformApi.reindexIndex(name),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.indexStatus });
      void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.jobs });
    },
  });

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => reindexAll.mutate()} disabled={reindexAll.isPending}>
          {reindexAll.isPending ? 'Reindexing…' : 'Reindex All Indexes'}
        </Button>
        <Button variant="outline" onClick={() => refetch()}>Refresh Status</Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-32 animate-pulse rounded-lg bg-muted" />)
          : (indexes ?? INDEX_NAMES.map((n) => ({ indexName: n, numberOfDocuments: 0, isIndexing: false }))).map((idx) => (
              <Card key={idx.indexName}>
                <CardHeader>
                  <CardTitle className="text-base capitalize">{idx.indexName}</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3">
                  <p className="text-2xl font-bold tabular-nums">{idx.numberOfDocuments.toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground">documents indexed</p>
                  {idx.isIndexing && <Badge variant="outline">Indexing…</Badge>}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => reindexOne.mutate(idx.indexName)}
                    disabled={reindexOne.isPending}
                  >
                    Reindex
                  </Button>
                </CardContent>
              </Card>
            ))}
      </div>

      {!!jobs?.length && (
        <Card>
          <CardHeader><CardTitle className="text-base">Recent Index Jobs</CardTitle></CardHeader>
          <CardContent>
            <div className="divide-y">
              {jobs.slice(0, 10).map((job) => (
                <div key={job.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-sm font-medium capitalize">{job.indexName}</p>
                    <p className="text-xs text-muted-foreground">{new Date(job.createdAt).toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{job.documentsCount} docs</span>
                    <Badge variant={job.status === 'completed' ? 'default' : job.status === 'failed' ? 'destructive' : 'outline'}>
                      {job.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function SynonymsTab() {
  const [term, setTerm] = useState('');
  const [synonyms, setSynonyms] = useState('');
  const qc = useQueryClient();

  const { data: rows, refetch } = useQuery({
    queryKey: queryKeys.searchPlatform.synonyms,
    queryFn: async () => {
      const res = await searchPlatformApi.listSynonyms();
      return (res.data ?? []) as Array<{ id: string; term: string; synonyms: string[] }>;
    },
  });

  const save = useMutation({
    mutationFn: () =>
      searchPlatformApi.upsertSynonym({
        term,
        synonyms: synonyms.split(',').map((s) => s.trim()).filter(Boolean),
      }),
    onSuccess: () => {
      setTerm('');
      setSynonyms('');
      void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.synonyms });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => searchPlatformApi.deleteSynonym(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.synonyms }),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-base">Add Synonym Group</CardTitle></CardHeader>
        <CardContent className="grid gap-4">
          <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Primary term (e.g. toy)" />
          <Input value={synonyms} onChange={(e) => setSynonyms(e.target.value)} placeholder="Synonyms, comma-separated" />
          <Button onClick={() => save.mutate()} disabled={save.isPending || !term}>Save Synonym</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Active Synonyms</CardTitle></CardHeader>
        <CardContent>
          {!rows?.length ? (
            <p className="text-sm text-muted-foreground">No synonyms configured.</p>
          ) : (
            <div className="divide-y">
              {rows.map((row) => (
                <div key={row.id} className="flex items-start justify-between gap-4 py-2.5">
                  <div>
                    <p className="text-sm font-medium">{row.term}</p>
                    <p className="text-xs text-muted-foreground">
                      {(Array.isArray(row.synonyms) ? row.synonyms : []).join(', ')}
                    </p>
                  </div>
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={() => remove.mutate(row.id)}>Delete</Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StopWordsTab() {
  const [word, setWord] = useState('');
  const qc = useQueryClient();

  const { data: rows } = useQuery({
    queryKey: queryKeys.searchPlatform.stopWords,
    queryFn: async () => {
      const res = await searchPlatformApi.listStopWords();
      return (res.data ?? []) as Array<{ id: string; word: string }>;
    },
  });

  const add = useMutation({
    mutationFn: () => searchPlatformApi.addStopWord(word),
    onSuccess: () => {
      setWord('');
      void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.stopWords });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => searchPlatformApi.deleteStopWord(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.stopWords }),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-base">Add Stop Word</CardTitle></CardHeader>
        <CardContent className="flex gap-2">
          <Input value={word} onChange={(e) => setWord(e.target.value)} placeholder="Word to ignore…" className="flex-1" />
          <Button onClick={() => add.mutate()} disabled={add.isPending || !word}>Add</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Stop Words</CardTitle></CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {(rows ?? []).map((row) => (
              <Badge key={row.id} variant="outline" className="gap-1">
                {row.word}
                <button type="button" className="ml-1 hover:text-destructive" onClick={() => remove.mutate(row.id)}>×</button>
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function RulesTab() {
  const [ruleType, setRuleType] = useState('pin');
  const [queryPattern, setQueryPattern] = useState('');
  const [entityId, setEntityId] = useState('');
  const qc = useQueryClient();

  const { data: rules } = useQuery({
    queryKey: queryKeys.searchPlatform.rules,
    queryFn: async () => {
      const res = await searchPlatformApi.listRules();
      return (res.data ?? []) as Array<{ id: string; ruleType: string; queryPattern: string | null; entityId: string | null; boostScore: number; isActive: boolean }>;
    },
  });

  const create = useMutation({
    mutationFn: () =>
      searchPlatformApi.createRule({
        ruleType,
        queryPattern: queryPattern || null,
        entityType: 'product',
        entityId: entityId || null,
        boostScore: ruleType === 'boost' ? 10 : 0,
        isActive: true,
      }),
    onSuccess: () => {
      setQueryPattern('');
      setEntityId('');
      void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.rules });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => searchPlatformApi.deleteRule(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.searchPlatform.rules }),
  });

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader><CardTitle className="text-base">Create Ranking Rule</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">Rule Type</label>
            <select
              value={ruleType}
              onChange={(e) => setRuleType(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="pin">Pin (always show first)</option>
              <option value="boost">Boost (move up in results)</option>
              <option value="hide">Hide (exclude from results)</option>
            </select>
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">Query Pattern (optional)</label>
            <Input value={queryPattern} onChange={(e) => setQueryPattern(e.target.value)} placeholder="e.g. lego" />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <label className="text-sm font-medium">Product Entity ID</label>
            <Input value={entityId} onChange={(e) => setEntityId(e.target.value)} placeholder="UUID of product to pin/boost/hide" />
          </div>
          <Button onClick={() => create.mutate()} disabled={create.isPending || !entityId}>Create Rule</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Active Rules</CardTitle></CardHeader>
        <CardContent>
          {!rules?.length ? (
            <p className="text-sm text-muted-foreground">No ranking rules configured.</p>
          ) : (
            <div className="divide-y">
              {rules.map((rule) => (
                <div key={rule.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{rule.ruleType}</Badge>
                      {rule.queryPattern && <code className="text-xs">{rule.queryPattern}</code>}
                    </div>
                    <p className="text-xs text-muted-foreground font-mono mt-0.5">{rule.entityId}</p>
                  </div>
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={() => remove.mutate(rule.id)}>Delete</Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function SearchPlatformPage() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');

  return (
    <>
      <PageHeader
        title="Search Platform"
        description="Meilisearch index management, synonyms, ranking rules, and search analytics"
      />

      <div className="border-b mb-6">
        <nav className="flex gap-1 overflow-x-auto pb-px">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
                activeTab === tab.id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'dashboard' && <DashboardTab />}
      {activeTab === 'indexes' && <IndexesTab />}
      {activeTab === 'synonyms' && <SynonymsTab />}
      {activeTab === 'stop-words' && <StopWordsTab />}
      {activeTab === 'rules' && <RulesTab />}
    </>
  );
}
