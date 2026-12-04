'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge } from '@repo/ui/badge';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { aiProviderApi, PROVIDER_LABEL, type AiProvider, type ProviderStatus, type ProviderTestResult } from '@/lib/api/ai-provider';
import { formatDateTime } from '@/lib/utils';

const KEY_ENV: Record<AiProvider, string> = { claude: 'ANTHROPIC_API_KEY', openai: 'OPENAI_API_KEY' };

function statusBadge(s: ProviderStatus) {
  if (s.usable) return <Badge variant="success">Ready</Badge>;
  if (s.breaker?.kind === 'billing') return <Badge variant="danger">Out of credit</Badge>;
  if (s.breaker?.kind === 'auth') return <Badge variant="danger">Key rejected</Badge>;
  if (!s.keySet) return <Badge variant="neutral">No API key</Badge>;
  if (!s.configured) return <Badge variant="warning">Turned off</Badge>;
  return <Badge variant="warning">Unavailable</Badge>;
}

/**
 * One provider's state on AI Settings: key present (never the key itself),
 * models, last error, and a Test connection button that makes one tiny call.
 */
export function ProviderStatusCard({
  provider,
  status,
  isPrimary,
  onTested,
}: {
  provider: AiProvider;
  status: ProviderStatus;
  isPrimary: boolean;
  onTested: (r: ProviderTestResult) => void;
}) {
  const testM = useMutation({
    mutationFn: async () => (await aiProviderApi.test(provider)).data,
    onSuccess: (r) => {
      if (!r) return;
      if (r.ok) toast.success(`${PROVIDER_LABEL[provider]} answered in ${r.latencyMs} ms (${r.model}).`);
      else toast.error(`${PROVIDER_LABEL[provider]} test failed: ${r.message ?? r.errorKind ?? 'unknown error'}`);
      onTested(r);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Test failed'),
  });
  const last = testM.data;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          {PROVIDER_LABEL[provider]}
          {isPrimary ? <Badge variant="info">Primary</Badge> : null}
        </CardTitle>
        {statusBadge(status)}
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted-foreground">API key</dt>
          <dd>{status.keySet ? `Set on the server (${KEY_ENV[provider]})` : `Not set — add ${KEY_ENV[provider]} on Railway`}</dd>
          {provider === 'claude' && status.claudeEnabledFlag === false ? (
            <>
              <dt className="text-muted-foreground">Switch</dt>
              <dd>CLAUDE_ENABLED is off on the server</dd>
            </>
          ) : null}
          {Object.entries(status.models).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-mono text-xs">{v}</dd>
            </div>
          ))}
          {status.visionDetail ? (
            <>
              <dt className="text-muted-foreground">Image detail</dt>
              <dd>{status.visionDetail}</dd>
            </>
          ) : null}
        </dl>
        {status.reason ? <p className="text-amber-700 dark:text-amber-300">{status.reason}</p> : null}
        {status.configProblems?.length ? (
          <ul className="list-disc pl-5 text-amber-700 dark:text-amber-300">
            {status.configProblems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : null}
        {status.lastError ? (
          <p className="text-red-700 dark:text-red-300">
            Last error ({status.lastError.kind}
            {status.lastError.at ? `, ${formatDateTime(status.lastError.at)}` : ''}): {status.lastError.message}
          </p>
        ) : null}
        <div className="flex items-center gap-3">
          <Button size="sm" variant="outline" onClick={() => testM.mutate()} disabled={testM.isPending || !status.keySet}>
            {testM.isPending ? 'Testing…' : 'Test connection'}
          </Button>
          {last ? (
            <span className={last.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}>
              {last.ok ? `OK · ${last.latencyMs} ms` : `Failed: ${last.message ?? last.errorKind}`}
            </span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
