'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Switch } from '@repo/ui/switch';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { ProviderStatusCard } from '@/components/ai/settings/provider-status-card';
import { TaskOverrides } from '@/components/ai/settings/task-overrides';
import {
  AI_PROVIDERS,
  aiProviderApi,
  PROVIDER_LABEL,
  type AiProvider,
  type AiTask,
  type ProviderSelection,
  type TaskOverride,
} from '@/lib/api/ai-provider';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime } from '@/lib/utils';

type Draft = Pick<ProviderSelection, 'primary' | 'overrides' | 'fallbackEnabled'>;

const sameDraft = (a: Draft, b: Draft) =>
  a.primary === b.primary && a.fallbackEnabled === b.fallbackEnabled && JSON.stringify(a.overrides) === JSON.stringify(b.overrides);

/**
 * AI Settings: which provider (Claude or OpenAI) writes admin AI content.
 * Saving takes effect within seconds on the API and the worker; no redeploy.
 * API keys stay in the server's environment and are never shown here.
 */
export default function AiSettingsPage() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [advanced, setAdvanced] = useState(false);

  const viewQ = useQuery({
    queryKey: queryKeys.ai.providerSelection.view,
    queryFn: async () => (await aiProviderApi.get()).data,
  });

  const saveM = useMutation({
    mutationFn: async (input: Draft) => (await aiProviderApi.save(input)).data,
    onSuccess: (view) => {
      setDraft(null);
      if (view) qc.setQueryData(queryKeys.ai.providerSelection.view, view);
      void qc.invalidateQueries({ queryKey: queryKeys.ai.providerSelection.all });
      toast.success(view ? `Saved. Primary provider: ${PROVIDER_LABEL[view.selection.primary]}.` : 'Saved.');
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not save AI settings'),
  });

  if (viewQ.isError) {
    return (
      <div className="space-y-6">
        <PageHeader title="AI Settings" />
        <ErrorState error={viewQ.error} message="Could not load AI settings" onRetry={() => void viewQ.refetch()} section="AI Settings" />
      </div>
    );
  }
  const view = viewQ.data;
  if (!view) {
    return (
      <div className="space-y-6">
        <PageHeader title="AI Settings" />
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    );
  }

  const saved: Draft = { primary: view.selection.primary, overrides: view.selection.overrides, fallbackEnabled: view.selection.fallbackEnabled };
  const current = draft ?? saved;
  const dirty = !sameDraft(current, saved);
  const edit = (patch: Partial<Draft>) => setDraft({ ...current, ...patch });
  const setOverride = (task: AiTask, value: TaskOverride) => edit({ overrides: { ...current.overrides, [task]: value } });
  const overrideCount = Object.values(current.overrides).filter((v) => v !== 'default').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Settings"
        description="Choose which AI writes admin content: SEO, alt text, content packs, product upload and long-form. Takes effect within seconds, no redeploy."
        meta={
          view.selection.updatedAt ? (
            <span className="text-xs text-muted-foreground">Last changed {formatDateTime(view.selection.updatedAt)}</span>
          ) : undefined
        }
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setDraft(null)} disabled={!dirty || saveM.isPending}>
              Discard
            </Button>
            <Button onClick={() => saveM.mutate(current)} disabled={!dirty || saveM.isPending}>
              {saveM.isPending ? 'Saving…' : 'Save'}
            </Button>
          </div>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Primary provider</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div role="radiogroup" aria-label="Primary provider" className="flex flex-wrap gap-2">
            {AI_PROVIDERS.map((p: AiProvider) => {
              const st = view.providers[p];
              return (
                <Button
                  key={p}
                  role="radio"
                  aria-checked={current.primary === p}
                  variant={current.primary === p ? 'default' : 'outline'}
                  onClick={() => edit({ primary: p })}
                  disabled={saveM.isPending}
                >
                  {PROVIDER_LABEL[p]}
                  {!st.usable ? <span className="ml-2 text-xs opacity-80">({st.keySet ? 'unavailable' : 'no key'})</span> : null}
                </Button>
              );
            })}
          </div>
          {!view.providers[current.primary].usable ? (
            <p className="text-sm text-amber-700 dark:text-amber-300">
              {view.providers[current.primary].reason ?? `${PROVIDER_LABEL[current.primary]} cannot be used right now.`}
            </p>
          ) : null}
          <label className="flex items-start gap-3 text-sm">
            <Switch
              checked={current.fallbackEnabled}
              onCheckedChange={(v) => edit({ fallbackEnabled: v })}
              disabled={saveM.isPending}
              aria-label="Fall back to the other provider"
            />
            <span>
              <span className="font-medium">Fall back to the other provider</span>
              <span className="block text-muted-foreground">
                If the chosen provider is out of credit or rejects its key, retry once on the other one. Both attempts are logged.
              </span>
            </span>
          </label>
          {dirty ? <p className="text-sm text-muted-foreground">Unsaved changes.</p> : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {AI_PROVIDERS.map((p) => (
          <ProviderStatusCard
            key={p}
            provider={p}
            status={view.providers[p]}
            isPrimary={saved.primary === p}
            onTested={() => void qc.invalidateQueries({ queryKey: queryKeys.ai.providerSelection.all })}
          />
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">
            Advanced: per-task provider{overrideCount ? ` (${overrideCount} override${overrideCount === 1 ? '' : 's'})` : ''}
          </CardTitle>
          <Button variant="ghost" size="sm" onClick={() => setAdvanced((v) => !v)} aria-expanded={advanced}>
            {advanced ? 'Hide' : 'Show'}
          </Button>
        </CardHeader>
        {advanced ? (
          <CardContent>
            <TaskOverrides
              primary={current.primary}
              overrides={current.overrides}
              effective={view.effective}
              dirty={dirty}
              onChange={setOverride}
              disabled={saveM.isPending}
            />
          </CardContent>
        ) : null}
      </Card>

      <p className="text-xs text-muted-foreground">
        API keys live in the API and worker environment on Railway (ANTHROPIC_API_KEY, OPENAI_API_KEY) and are never stored or shown here. AI drafts always wait in
        the review queue; nothing is written to a live product without approval, whichever provider wrote it.
      </p>
    </div>
  );
}
