'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Eye, Pencil } from 'lucide-react';
import {
  POLICY_TYPES,
  POLICY_TYPE_LABELS,
  policyPublicPath,
  type PolicyType,
} from '@repo/types';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { CmsRichTextEditor } from '@/components/cms/cms-rich-text-editor';
import { ContentPreview } from '@/components/cms/content-preview';
import { SlugField } from '@/components/cms/slug-field';
import { PublicPath } from '@/components/cms/public-path';
import { SaveStatus } from '@/components/cms/save-status';
import { useContentEditor } from '@/components/cms/use-content-editor';
import { ErrorState } from '@/components/error-state';
import { PageSkeleton } from '@/components/skeletons';
import { cmsExperienceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

interface PolicyForm {
  type: PolicyType;
  title: string;
  slug: string;
  content: string;
}

interface PolicyEntity {
  id: string;
  type: string;
  title: string;
  slug: string;
  content: string;
  version: number;
  isActive: boolean;
  updatedAt: string;
}

const emptyForm: PolicyForm = { type: 'privacy', title: '', slug: '', content: '' };

export default function PolicyEditorPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const params = useParams<{ id: string }>();
  const routeId = params?.id ?? 'new';
  const isNew = routeId === 'new';

  const [policyId, setPolicyId] = useState<string | null>(isNew ? null : routeId);
  const [form, setForm] = useState<PolicyForm>(emptyForm);
  const [isActive, setIsActive] = useState(false);
  const [version, setVersion] = useState<number | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');
  const [hydrated, setHydrated] = useState(isNew);

  const policyQuery = useQuery({
    enabled: !isNew,
    queryKey: queryKeys.cms.policies.detail(routeId),
    queryFn: async ({ signal }) => {
      const res = await cmsExperienceApi.getPolicy(routeId, { signal });
      return res.data as PolicyEntity;
    },
  });

  // Seed the form once. Re-seeding on every refetch is what made edits vanish
  // elsewhere in the admin, so server state only lands here on first load.
  useEffect(() => {
    const p = policyQuery.data;
    if (!p || hydrated) return;
    setForm({
      type: (POLICY_TYPES.includes(p.type as PolicyType) ? p.type : 'custom') as PolicyType,
      title: p.title ?? '',
      slug: p.slug ?? '',
      content: p.content ?? '',
    });
    setIsActive(Boolean(p.isActive));
    setVersion(p.version ?? null);
    setUpdatedAt(p.updatedAt ?? null);
    setPolicyId(p.id);
    setHydrated(true);
  }, [policyQuery.data, hydrated]);

  const applyServerState = useCallback(
    (entity: PolicyEntity) => {
      setIsActive(Boolean(entity.isActive));
      setVersion(entity.version ?? null);
      setUpdatedAt(entity.updatedAt ?? null);
      // The server normalizes the slug; adopt its answer rather than keeping
      // whatever was typed.
      if (entity.slug) setForm((f) => ({ ...f, slug: entity.slug }));
      if (!policyId && entity.id) {
        setPolicyId(entity.id);
        // Swap the URL from /new to the real id without a navigation flash.
        router.replace(`/cms/policies/${entity.id}`);
      }
    },
    [policyId, router],
  );

  const editor = useContentEditor<PolicyEntity>({
    save: async () => {
      const payload = { ...form };
      const res = policyId
        ? await cmsExperienceApi.updatePolicy(policyId, payload)
        : await cmsExperienceApi.createPolicy(payload);
      return res.data as PolicyEntity;
    },
    publish: async () => {
      if (!policyId) throw new Error('Save the policy before publishing.');
      const res = await cmsExperienceApi.publishPolicy(policyId);
      return res.data as PolicyEntity;
    },
    unpublish: async () => {
      if (!policyId) throw new Error('Nothing to unpublish yet.');
      const res = await cmsExperienceApi.unpublishPolicy(policyId);
      return res.data as PolicyEntity;
    },
    onServerState: applyServerState,
    invalidateKeys: [queryKeys.cms.policies.all],
    // A brand-new policy has no id yet, so autosave would create duplicates on
    // every pause. It starts once the first explicit save has an id.
    autosaveMs: policyId ? 2000 : 0,
  });

  const update = useCallback(
    <K extends keyof PolicyForm>(key: K, value: PolicyForm[K]) => {
      setForm((f) => ({ ...f, [key]: value }));
      editor.markDirty();
    },
    [editor],
  );

  const publicUrl = form.slug ? policyPublicPath(form.slug) : null;
  const canSave = Boolean(form.title.trim()) && Boolean(form.content.trim());
  const canPublish = canSave && Boolean(policyId);

  const typeOptions = useMemo(
    () => POLICY_TYPES.map((t) => ({ value: t, label: POLICY_TYPE_LABELS[t] })),
    [],
  );

  if (!isNew && policyQuery.isLoading) return <PageSkeleton />;
  if (!isNew && policyQuery.isError) {
    return <ErrorState onRetry={() => void policyQuery.refetch()} />;
  }

  return (
    <div className="pb-24">
      {/* Header — identity, live state, and the primary actions, always visible. */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2 mb-1 text-muted-foreground"
            onClick={() => router.push('/cms/policies')}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Policies
          </Button>
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {form.title || (isNew ? 'New policy' : 'Untitled policy')}
          </h1>
          <div className="mt-1.5 flex items-center gap-3">
            <Badge variant={isActive ? 'default' : 'secondary'}>
              {isActive ? 'Published' : 'Draft'}
            </Badge>
            <SaveStatus state={editor.state} onRetry={() => void editor.save()} />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="flex items-center rounded-md border p-0.5" role="group" aria-label="Editor mode">
            <button
              type="button"
              aria-pressed={tab === 'edit'}
              onClick={() => setTab('edit')}
              className={cn(
                'flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors',
                tab === 'edit' ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground',
              )}
            >
              <Pencil className="h-3.5 w-3.5" /> Edit
            </button>
            <button
              type="button"
              aria-pressed={tab === 'preview'}
              onClick={() => setTab('preview')}
              className={cn(
                'flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors',
                tab === 'preview' ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground',
              )}
            >
              <Eye className="h-3.5 w-3.5" /> Preview
            </button>
          </div>

          <Button
            variant="outline"
            disabled={!canSave || editor.isBusy}
            onClick={() => void editor.save()}
          >
            {editor.state.status === 'saving' ? 'Saving…' : 'Save draft'}
          </Button>

          {isActive ? (
            <Button
              variant="outline"
              disabled={editor.isBusy}
              onClick={() => void editor.unpublish()}
            >
              {editor.state.status === 'publishing' ? 'Working…' : 'Unpublish'}
            </Button>
          ) : (
            <Button
              disabled={!canPublish || editor.isBusy}
              title={!policyId ? 'Save the policy once before publishing' : undefined}
              onClick={() => void editor.publish()}
            >
              {editor.state.status === 'publishing' ? 'Publishing…' : 'Publish'}
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Main editing surface — full width, not a side panel. */}
        <div className="min-w-0 space-y-4">
          {tab === 'edit' ? (
            <Card>
              <CardContent className="space-y-4 pt-6">
                <div className="space-y-1.5">
                  <Label htmlFor="policy-title">Title</Label>
                  <Input
                    id="policy-title"
                    value={form.title}
                    onChange={(e) => update('title', e.target.value)}
                    placeholder="Privacy Policy"
                  />
                </div>

                <SlugField
                  title={form.title}
                  slug={form.slug}
                  onSlugChange={(slug) => update('slug', slug)}
                  publicPathPrefix="/policies"
                />

                <div className="space-y-1.5">
                  <Label>Content</Label>
                  <CmsRichTextEditor
                    value={form.content}
                    onChange={(content) => update('content', content)}
                    mediaUsage={
                      policyId
                        ? { entityType: 'policy', entityId: policyId, field: 'content' }
                        : undefined
                    }
                    minHeight="420px"
                  />
                </div>
              </CardContent>
            </Card>
          ) : (
            <ContentPreview
              title={form.title}
              html={form.content}
              eyebrow={publicUrl ?? 'Preview'}
            />
          )}
        </div>

        {/* Sidebar — publishing metadata and the public path. */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Publishing</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Status</span>
                <Badge variant={isActive ? 'default' : 'secondary'}>
                  {isActive ? 'Published' : 'Draft'}
                </Badge>
              </div>
              {version != null ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Version</span>
                  <span className="font-mono text-xs">{version}</span>
                </div>
              ) : null}
              {updatedAt ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Last updated</span>
                  <span className="text-xs">{new Date(updatedAt).toLocaleString()}</span>
                </div>
              ) : null}
              {publicUrl ? <PublicPath path={publicUrl} live={isActive} /> : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Classification</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1.5">
                <Label htmlFor="policy-type">Type</Label>
                <select
                  id="policy-type"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={form.type}
                  onChange={(e) => update('type', e.target.value as PolicyType)}
                >
                  {typeOptions.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Sticky action bar — the primary actions stay reachable on long documents. */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 px-4 py-3 backdrop-blur lg:pl-[var(--sidebar-width,16rem)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <SaveStatus state={editor.state} onRetry={() => void editor.save()} />
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!canSave || editor.isBusy}
              onClick={() => void editor.save()}
            >
              Save draft
            </Button>
            {isActive ? (
              <Button size="sm" variant="outline" disabled={editor.isBusy} onClick={() => void editor.unpublish()}>
                Unpublish
              </Button>
            ) : (
              <Button size="sm" disabled={!canPublish || editor.isBusy} onClick={() => void editor.publish()}>
                Publish
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
