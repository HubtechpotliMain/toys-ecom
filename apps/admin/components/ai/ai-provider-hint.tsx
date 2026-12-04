'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { badgeVariants } from '@repo/ui/badge';
import { aiProviderApi, PROVIDER_LABEL, type AiTask } from '@/lib/api/ai-provider';
import { queryKeys } from '@/lib/query-keys';

/** Shared, cached read of which provider each AI task will use (AI Settings). */
export function useEffectiveAiProviders() {
  return useQuery({
    queryKey: queryKeys.ai.providerSelection.effective,
    queryFn: async () => (await aiProviderApi.effective()).data,
    staleTime: 15_000,
    retry: false,
  });
}

/**
 * "AI: OpenAI" next to an AI action, so the admin knows who will write the
 * draft before pressing it. Shows a warning when no provider can run the task,
 * and nothing while loading or when the admin cannot read AI settings.
 */
export function AiProviderHint({ task, className }: { task: AiTask; className?: string }) {
  const q = useEffectiveAiProviders();
  const t = q.data?.tasks?.[task];
  if (!t) return null;
  if (!t.provider) {
    return (
      <Link href="/ai/settings" className={className} title={t.problem}>
        <span className={badgeVariants({ variant: 'warning' })}>AI unavailable — open AI Settings</span>
      </Link>
    );
  }
  const label = PROVIDER_LABEL[t.provider];
  const title = t.fellBackFrom ? `${PROVIDER_LABEL[t.fellBackFrom]} is unavailable, so ${label} will be used (fallback).` : `${label} will write this. Change it in AI Settings.`;
  return (
    <Link href="/ai/settings" className={className} title={title}>
      <span className={badgeVariants({ variant: t.fellBackFrom ? 'warning' : 'info' })}>
        AI: {label}
        {t.fellBackFrom ? ' (fallback)' : ''}
      </span>
    </Link>
  );
}
