'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Textarea } from '@repo/ui/textarea';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { EntityFaqTab } from '@/components/cms/entity-faq-tab';
import { ControlCenterPanel } from '@/components/seo/control-center-panel';
import { HealthPanel } from '@/components/seo/health-panel';
import { ProductQualityPanel } from '@/components/seo/product-quality-panel';
import { GooglePanel } from '@/components/seo/google-panel';
import { seoApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@repo/ui/utils';

// ─── Tab types ───────────────────────────────────────────────────────────────

type Tab = 'dashboard' | 'health' | 'quality' | 'google' | 'metadata' | 'templates' | 'redirects' | 'faqs' | 'audit' | 'schema' | 'keywords';

const TABS: { id: Tab; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'health', label: 'Daily health' },
  { id: 'quality', label: 'Product quality' },
  { id: 'google', label: 'Google data' },
  { id: 'metadata', label: 'Metadata' },
  { id: 'templates', label: 'Templates' },
  { id: 'redirects', label: 'Redirects' },
  { id: 'faqs', label: 'Page FAQs' },
  { id: 'audit', label: 'Audit' },
  { id: 'schema', label: 'Schema Preview' },
  { id: 'keywords', label: 'Keywords' },
];

// ─── Score Badge ─────────────────────────────────────────────────────────────

function ScoreBadge({ score }: { score: number }) {
  const color = score >= 80 ? 'bg-green-100 text-green-800' : score >= 50 ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800';
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums', color)}>
      {score}
    </span>
  );
}

// ─── Dashboard Tab ────────────────────────────────────────────────────────────

function DashboardTab() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.seo.dashboard,
    queryFn: async () => {
      const res = await seoApi.getDashboard();
      return res.data as {
        lowScores: Array<{ entityType: string; entityId: string; overallScore: number }>;
        recentAudits: Array<{ entityType: string; entityId: string; score: number; auditedAt: string; issues: unknown[] }>;
      } | null;
    },
  });

  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (isLoading) return <div className="animate-pulse h-64 rounded-lg bg-muted" />;

  return (
    <div className="grid gap-6">
      <ControlCenterPanel />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Pages Needing Attention</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{data?.lowScores?.length ?? 0}</p>
            <p className="text-xs text-muted-foreground mt-1">Score below 50</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Recent Audits</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{data?.recentAudits?.length ?? 0}</p>
            <p className="text-xs text-muted-foreground mt-1">Last 24 hours</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Avg. Audit Score</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">
              {data?.recentAudits?.length
                ? Math.round(data.recentAudits.reduce((a, b) => a + b.score, 0) / data.recentAudits.length)
                : '—'}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Based on recent audits</p>
          </CardContent>
        </Card>
      </div>

      {!!data?.lowScores?.length && (
        <Card>
          <CardHeader><CardTitle className="text-base">Low Score Entities</CardTitle></CardHeader>
          <CardContent>
            <div className="divide-y">
              {data.lowScores.map((s) => (
                <div key={s.entityId} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-sm font-medium capitalize">{s.entityType}</p>
                    <p className="text-xs text-muted-foreground font-mono">{s.entityId.slice(0, 8)}…</p>
                  </div>
                  <ScoreBadge score={s.overallScore} />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {!!data?.recentAudits?.length && (
        <Card>
          <CardHeader><CardTitle className="text-base">Recent Audits</CardTitle></CardHeader>
          <CardContent>
            <div className="divide-y">
              {data.recentAudits.map((a, i) => (
                <div key={i} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-sm font-medium capitalize">{a.entityType}</p>
                    <p className="text-xs text-muted-foreground">{new Date(a.auditedAt).toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">{Array.isArray(a.issues) ? a.issues.length : 0} issues</span>
                    <ScoreBadge score={a.score} />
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

// ─── Metadata Tab ─────────────────────────────────────────────────────────────

function MetadataTab() {
  const [path, setPath] = useState('/');
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [canonicalUrl, setCanonicalUrl] = useState('');
  const [ogTitle, setOgTitle] = useState('');
  const [ogDescription, setOgDescription] = useState('');
  const [robots, setRobots] = useState('index,follow');

  const trimmedPath = path.trim().startsWith('/') ? path.trim() : `/${path.trim()}`;

  const { data, isLoading, refetch } = useQuery({
    queryKey: [...queryKeys.seo.config, trimmedPath],
    queryFn: async () => {
      const res = await seoApi.getMetadata(trimmedPath);
      return (res.data ?? null) as Record<string, string> | null;
    },
  });

  const qc = useQueryClient();
  const upsert = useMutation({
    mutationFn: () =>
      seoApi.upsertMetadata({
        path: trimmedPath,
        metaTitle: metaTitle || null,
        metaDescription: metaDescription || null,
        canonicalUrl: canonicalUrl || null,
        ogTitle: ogTitle || null,
        ogDescription: ogDescription || null,
        robots: robots || 'index,follow',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [...queryKeys.seo.config, trimmedPath] });
    },
  });

  const loadFromData = () => {
    if (!data) return;
    setMetaTitle(data.metaTitle ?? '');
    setMetaDescription(data.metaDescription ?? '');
    setCanonicalUrl(data.canonicalUrl ?? '');
    setOgTitle(data.ogTitle ?? '');
    setOgDescription(data.ogDescription ?? '');
    setRobots(data.robots ?? 'index,follow');
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-base">Lookup</CardTitle></CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex gap-2">
            <Input
              value={path}
              onChange={(e) => setPath(e.target.value)}
              placeholder="/products/some-slug"
              className="flex-1"
            />
            <Button variant="outline" onClick={() => refetch()} disabled={isLoading}>Load</Button>
          </div>
          {data ? (
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Stored record found</span>
                <Button variant="ghost" size="sm" onClick={loadFromData}>Load into form</Button>
              </div>
              <pre className="overflow-auto rounded-md bg-muted p-3 text-xs max-h-48">{JSON.stringify(data, null, 2)}</pre>
            </div>
          ) : (
            !isLoading && <p className="text-sm text-muted-foreground">No metadata found for this path.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Edit / Create Override</CardTitle></CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">Meta Title <span className="text-muted-foreground">(max 60 chars)</span></label>
            <Input value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} placeholder="Enter meta title…" maxLength={60} />
            <p className="text-xs text-muted-foreground text-right">{metaTitle.length}/60</p>
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">Meta Description <span className="text-muted-foreground">(max 160 chars)</span></label>
            <Textarea value={metaDescription} onChange={(e) => setMetaDescription(e.target.value)} placeholder="Enter meta description…" rows={3} maxLength={160} />
            <p className="text-xs text-muted-foreground text-right">{metaDescription.length}/160</p>
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">Canonical URL</label>
            <Input value={canonicalUrl} onChange={(e) => setCanonicalUrl(e.target.value)} placeholder="https://…" />
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">OG Title</label>
            <Input value={ogTitle} onChange={(e) => setOgTitle(e.target.value)} placeholder="Social share title…" />
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">OG Description</label>
            <Textarea value={ogDescription} onChange={(e) => setOgDescription(e.target.value)} placeholder="Social share description…" rows={2} />
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">Robots</label>
            <Input value={robots} onChange={(e) => setRobots(e.target.value)} placeholder="index,follow" />
          </div>
          <Button onClick={() => upsert.mutate()} disabled={upsert.isPending}>
            {upsert.isPending ? 'Saving…' : 'Save Override'}
          </Button>
        </CardContent>
      </Card>

      {/* SERP Preview */}
      {(metaTitle || data?.metaTitle) && (
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">SERP Preview</CardTitle></CardHeader>
          <CardContent>
            <div className="rounded-md border p-4 max-w-xl">
              <p className="text-[#1a0dab] text-lg hover:underline cursor-pointer truncate">
                {metaTitle || data?.metaTitle}
              </p>
              <p className="text-[#006621] text-sm">
                {process.env.NEXT_PUBLIC_SITE_URL ?? 'https://khilonajunction.com'}{trimmedPath}
              </p>
              <p className="text-sm text-[#545454] line-clamp-2 mt-0.5">
                {metaDescription || data?.metaDescription || 'No description set.'}
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ─── Templates Tab ────────────────────────────────────────────────────────────

const DEFAULT_ENTITY_TYPES = ['product', 'category', 'brand', 'collection', 'blog', 'page', 'policy', 'explore'];

function TemplatesTab() {
  const [selected, setSelected] = useState('product');
  const [titleTemplate, setTitleTemplate] = useState('');
  const [descTemplate, setDescTemplate] = useState('');
  const [ogTitleTemplate, setOgTitleTemplate] = useState('');
  const [robotsDefault, setRobotsDefault] = useState('index,follow');

  const { data: templates } = useQuery({
    queryKey: queryKeys.seo.templates,
    queryFn: async () => {
      const res = await seoApi.listTemplates();
      return (res.data ?? []) as Array<{
        id: string;
        entityType: string;
        titleTemplate: string;
        descriptionTemplate: string;
        ogTitleTemplate: string | null;
        robotsDefault: string | null;
      }>;
    },
  });

  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: () =>
      seoApi.upsertTemplate({
        entityType: selected,
        titleTemplate,
        descriptionTemplate: descTemplate,
        ogTitleTemplate: ogTitleTemplate || null,
        robotsDefault: robotsDefault || 'index,follow',
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.seo.templates }),
  });

  const loadTemplate = (et: string) => {
    setSelected(et);
    const t = templates?.find((x) => x.entityType === et);
    setTitleTemplate(t?.titleTemplate ?? '');
    setDescTemplate(t?.descriptionTemplate ?? '');
    setOgTitleTemplate(t?.ogTitleTemplate ?? '');
    setRobotsDefault(t?.robotsDefault ?? 'index,follow');
  };

  const VARIABLES: Record<string, string[]> = {
    product: ['{{name}}', '{{brand}}', '{{category}}', '{{price}}', '{{ageMin}}', '{{ageMax}}'],
    category: ['{{name}}', '{{description}}'],
    brand: ['{{name}}', '{{description}}'],
    collection: ['{{name}}', '{{description}}'],
    blog: ['{{title}}', '{{excerpt}}', '{{authorName}}'],
    page: ['{{title}}', '{{description}}'],
    policy: ['{{title}}'],
    explore: ['{{name}}', '{{audience}}'],
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
      <div className="space-y-1">
        {DEFAULT_ENTITY_TYPES.map((et) => (
          <button
            key={et}
            onClick={() => loadTemplate(et)}
            className={cn(
              'w-full rounded-md px-3 py-2 text-left text-sm capitalize transition-colors',
              selected === et ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
            )}
          >
            {et}
            {templates?.some((t) => t.entityType === et) && (
              <span className="ml-2 text-xs opacity-60">✓</span>
            )}
          </button>
        ))}
      </div>

      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base capitalize">{selected} Template</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {VARIABLES[selected]?.length && (
              <div className="flex flex-wrap gap-1.5">
                <span className="text-xs text-muted-foreground self-center">Variables:</span>
                {VARIABLES[selected].map((v) => (
                  <code key={v} className="rounded bg-muted px-1.5 py-0.5 text-xs">{v}</code>
                ))}
              </div>
            )}
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">Title Template</label>
              <Input value={titleTemplate} onChange={(e) => setTitleTemplate(e.target.value)} placeholder="{{name}} | Khilona Junction" />
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">Description Template</label>
              <Textarea value={descTemplate} onChange={(e) => setDescTemplate(e.target.value)} placeholder="Shop {{name}} toys at Khilona Junction…" rows={3} />
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">OG Title Template</label>
              <Input value={ogTitleTemplate} onChange={(e) => setOgTitleTemplate(e.target.value)} placeholder="Same as title template or custom…" />
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">Default Robots</label>
              <Input value={robotsDefault} onChange={(e) => setRobotsDefault(e.target.value)} placeholder="index,follow" />
            </div>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save Template'}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ─── Redirects Tab ────────────────────────────────────────────────────────────

function RedirectsTab() {
  const [fromPath, setFromPath] = useState('');
  const [toPath, setToPath] = useState('');
  const [statusCode, setStatusCode] = useState('301');
  const [notes, setNotes] = useState('');

  const qc = useQueryClient();

  const { data: redirects, isLoading } = useQuery({
    queryKey: queryKeys.seo.redirects,
    queryFn: async () => {
      const res = await seoApi.listRedirects();
      return (res.data ?? []) as Array<{
        id: string;
        fromPath: string;
        toPath: string;
        statusCode: number;
        hitCount: number;
        isActive: boolean;
        notes: string | null;
      }>;
    },
  });

  const create = useMutation({
    mutationFn: () =>
      seoApi.createRedirect({ fromPath, toPath, statusCode: +statusCode, notes: notes || null }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.seo.redirects });
      setFromPath(''); setToPath(''); setNotes('');
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => seoApi.deleteRedirect(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.seo.redirects }),
  });

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader><CardTitle className="text-base">Add Redirect</CardTitle></CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">From Path</label>
              <Input value={fromPath} onChange={(e) => setFromPath(e.target.value)} placeholder="/old-slug" />
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">To Path</label>
              <Input value={toPath} onChange={(e) => setToPath(e.target.value)} placeholder="/new-slug" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">Status Code</label>
              <select
                value={statusCode}
                onChange={(e) => setStatusCode(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="301">301 — Permanent</option>
                <option value="302">302 — Temporary</option>
                <option value="410">410 — Gone</option>
              </select>
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">Notes</label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reason for redirect…" />
            </div>
          </div>
          <Button onClick={() => create.mutate()} disabled={create.isPending || !fromPath || !toPath}>
            {create.isPending ? 'Creating…' : 'Create Redirect'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Active Redirects</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="animate-pulse h-32 rounded-md bg-muted" />
          ) : !redirects?.length ? (
            <p className="text-sm text-muted-foreground">No redirects configured.</p>
          ) : (
            <div className="divide-y">
              {redirects.map((r) => (
                <div key={r.id} className="flex items-start justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <code className="text-xs bg-muted px-1.5 py-0.5 rounded">{r.fromPath}</code>
                      <span className="text-muted-foreground">→</span>
                      <code className="text-xs bg-muted px-1.5 py-0.5 rounded">{r.toPath}</code>
                      <Badge variant="outline" className="text-xs">{r.statusCode}</Badge>
                    </div>
                    {r.notes && <p className="text-xs text-muted-foreground mt-1">{r.notes}</p>}
                    <p className="text-xs text-muted-foreground mt-0.5">{r.hitCount} hits</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive shrink-0"
                    onClick={() => remove.mutate(r.id)}
                    disabled={remove.isPending}
                  >
                    Delete
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Audit Tab ────────────────────────────────────────────────────────────────

function AuditTab() {
  const [entityType, setEntityType] = useState('product');
  const [entityId, setEntityId] = useState('');
  const [metaTitle, setAuditTitle] = useState('');
  const [metaDescription, setAuditDesc] = useState('');

  const audit = useMutation({
    mutationFn: () =>
      seoApi.auditEntity({ entityType, entityId, metaTitle: metaTitle || null, metaDescription: metaDescription || null }),
  });

  const result = audit.data?.data as {
    score: number;
    issues: Array<{ code: string; severity: string; message: string; field?: string }>;
    breakdown: Record<string, number>;
  } | undefined;

  const SEVERITY_COLOR: Record<string, string> = {
    critical: 'text-red-600',
    warning: 'text-yellow-600',
    info: 'text-blue-600',
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-base">Run SEO Audit</CardTitle></CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">Entity Type</label>
            <select
              value={entityType}
              onChange={(e) => setEntityType(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              {['product', 'category', 'brand', 'collection', 'blog', 'page'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">Entity ID</label>
            <Input value={entityId} onChange={(e) => setEntityId(e.target.value)} placeholder="UUID…" />
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">Meta Title (to audit)</label>
            <Input value={metaTitle} onChange={(e) => setAuditTitle(e.target.value)} placeholder="Current meta title…" />
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">Meta Description (to audit)</label>
            <Textarea value={metaDescription} onChange={(e) => setAuditDesc(e.target.value)} rows={3} placeholder="Current meta description…" />
          </div>
          <Button onClick={() => audit.mutate()} disabled={audit.isPending || !entityId}>
            {audit.isPending ? 'Auditing…' : 'Run Audit'}
          </Button>
        </CardContent>
      </Card>

      {result && (
        <div className="grid gap-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Overall Score</CardTitle></CardHeader>
            <CardContent>
              <div className="flex items-end gap-3">
                <p className="text-5xl font-bold tabular-nums">{result.score}</p>
                <p className="text-muted-foreground pb-1">/ 100</p>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                {Object.entries(result.breakdown).map(([k, v]) => (
                  <div key={k} className="flex justify-between rounded border px-2.5 py-1.5">
                    <span className="capitalize text-muted-foreground">{k}</span>
                    <ScoreBadge score={v} />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Issues ({result.issues.length})</CardTitle></CardHeader>
            <CardContent>
              {result.issues.length === 0 ? (
                <p className="text-sm text-green-600">No issues found.</p>
              ) : (
                <div className="divide-y">
                  {result.issues.map((issue, i) => (
                    <div key={i} className="py-2.5">
                      <div className="flex items-center gap-2">
                        <span className={cn('text-xs font-semibold', SEVERITY_COLOR[issue.severity] ?? '')}>
                          {issue.severity.toUpperCase()}
                        </span>
                        <code className="text-xs text-muted-foreground">{issue.code}</code>
                      </div>
                      <p className="text-sm mt-0.5">{issue.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

// ─── Schema Preview Tab ───────────────────────────────────────────────────────

function SchemaTab() {
  const [schemaType, setSchemaType] = useState<'organization' | 'website' | 'product' | 'article' | 'collection'>('organization');
  const [productData, setProductData] = useState(JSON.stringify({ name: 'Test Toy', slug: 'test-toy', description: 'A great toy', price: '499' }, null, 2));
  const [orgSchema, setOrgSchema] = useState<unknown>(null);
  const [error, setError] = useState('');

  const preview = useMutation({
    mutationFn: async () => {
      if (schemaType === 'organization') {
        const res = await seoApi.getOrgSchema();
        return res.data;
      }
      if (schemaType === 'website') {
        const res = await seoApi.getWebsiteSchema();
        return res.data;
      }
      if (schemaType === 'product') {
        const parsed = JSON.parse(productData);
        const res = await seoApi.previewProductSchema(parsed);
        return res.data;
      }
      if (schemaType === 'article') {
        const parsed = JSON.parse(productData);
        const res = await seoApi.previewArticleSchema(parsed);
        return res.data;
      }
      if (schemaType === 'collection') {
        const parsed = JSON.parse(productData);
        const res = await seoApi.previewCollectionSchema(parsed);
        return res.data;
      }
    },
    onError: (e) => setError(String(e)),
    onSuccess: (d) => { setOrgSchema(d); setError(''); },
  });

  const SCHEMA_INPUTS: Record<string, string> = {
    product: JSON.stringify({ name: 'Toy Name', slug: 'toy-name', description: 'Description', price: '499', brandName: 'LEGO', inStock: true }, null, 2),
    article: JSON.stringify({ title: 'Blog Post Title', slug: 'blog-post', excerpt: 'Short summary', publishedAt: new Date().toISOString() }, null, 2),
    collection: JSON.stringify({ name: 'Collection Name', slug: 'collection-slug', type: 'collections', description: 'Description' }, null, 2),
  };

  const handleTypeChange = (t: typeof schemaType) => {
    setSchemaType(t);
    if (SCHEMA_INPUTS[t]) setProductData(SCHEMA_INPUTS[t]);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-base">Schema Type</CardTitle></CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap gap-2">
            {(['organization', 'website', 'product', 'article', 'collection'] as const).map((t) => (
              <button
                key={t}
                onClick={() => handleTypeChange(t)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm capitalize border transition-colors',
                  schemaType === t ? 'bg-primary text-primary-foreground border-primary' : 'border-input hover:bg-muted',
                )}
              >
                {t}
              </button>
            ))}
          </div>
          {['product', 'article', 'collection'].includes(schemaType) && (
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">Input Data (JSON)</label>
              <Textarea
                value={productData}
                onChange={(e) => setProductData(e.target.value)}
                rows={8}
                className="font-mono text-xs"
              />
            </div>
          )}
          <Button onClick={() => preview.mutate()} disabled={preview.isPending}>
            {preview.isPending ? 'Generating…' : 'Generate Schema'}
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>

      {orgSchema != null ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Generated Schema</CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void navigator.clipboard.writeText(JSON.stringify(orgSchema, null, 2));
                }}
              >
                Copy
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <pre className="overflow-auto rounded-md bg-muted p-3 text-xs max-h-96">
              {JSON.stringify(orgSchema, null, 2)}
            </pre>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

// ─── Keywords Tab ─────────────────────────────────────────────────────────────

function KeywordsTab() {
  const [entityType, setEntityType] = useState('product');
  const [entityId, setEntityId] = useState('');
  const [keyword, setKeyword] = useState('');
  const [isPrimary, setIsPrimary] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const qc = useQueryClient();

  const { data: keywords, refetch } = useQuery({
    queryKey: [...queryKeys.seo.keywords, entityType, entityId],
    queryFn: async () => {
      if (!entityId) return [];
      const res = await seoApi.listKeywords(entityType, entityId);
      return (res.data ?? []) as Array<{ id: string; keyword: string; isPrimary: boolean; source: string }>;
    },
    enabled: loaded && !!entityId,
  });

  const add = useMutation({
    mutationFn: () =>
      seoApi.addKeyword({ entityType, entityId, keyword, isPrimary, source: 'manual' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [...queryKeys.seo.keywords, entityType, entityId] });
      setKeyword('');
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => seoApi.deleteKeyword(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...queryKeys.seo.keywords, entityType, entityId] }),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-base">Entity Lookup</CardTitle></CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">Entity Type</label>
            <select
              value={entityType}
              onChange={(e) => setEntityType(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              {['product', 'category', 'brand', 'collection', 'blog'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <Input value={entityId} onChange={(e) => setEntityId(e.target.value)} placeholder="Entity UUID…" className="flex-1" />
            <Button variant="outline" onClick={() => { setLoaded(true); void refetch(); }}>Load</Button>
          </div>
          <div className="flex gap-2">
            <Input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Add keyword…" className="flex-1" />
            <Button onClick={() => add.mutate()} disabled={add.isPending || !keyword || !entityId}>Add</Button>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isPrimary} onChange={(e) => setIsPrimary(e.target.checked)} />
            Primary keyword
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Keywords</CardTitle></CardHeader>
        <CardContent>
          {!loaded ? (
            <p className="text-sm text-muted-foreground">Load an entity to see keywords.</p>
          ) : !keywords?.length ? (
            <p className="text-sm text-muted-foreground">No keywords yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {keywords.map((kw) => (
                <div key={kw.id} className={cn('flex items-center gap-1 rounded-full border px-3 py-1 text-sm', kw.isPrimary && 'border-primary')}>
                  {kw.isPrimary && <span className="text-xs text-primary font-semibold">★</span>}
                  {kw.keyword}
                  <button
                    className="ml-1 text-muted-foreground hover:text-destructive"
                    onClick={() => remove.mutate(kw.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function SeoPage() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');

  return (
    <>
      <PageHeader title="SEO Engine" description="Enterprise SEO management — metadata, templates, redirects, audit, and schema" />

      {/* Tab Navigation */}
      <div className="border-b mb-6">
        <nav className="flex gap-1 overflow-x-auto pb-px">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
                activeTab === tab.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'dashboard' && <DashboardTab />}
      {activeTab === 'health' && <HealthPanel />}
      {activeTab === 'quality' && <ProductQualityPanel />}
      {activeTab === 'google' && <GooglePanel />}
      {activeTab === 'metadata' && <MetadataTab />}
      {activeTab === 'templates' && <TemplatesTab />}
      {activeTab === 'redirects' && <RedirectsTab />}
      {activeTab === 'faqs' && <EntityFaqTab />}
      {activeTab === 'audit' && <AuditTab />}
      {activeTab === 'schema' && <SchemaTab />}
      {activeTab === 'keywords' && <KeywordsTab />}
    </>
  );
}
