import { badgeVariants } from '@repo/ui/badge';
import { cn } from '@repo/ui/utils';
import { PROVIDER_LABEL, type AiProvider } from '@/lib/api/ai-provider';

/**
 * "Claude" / "OpenAI" tag for a draft or an action. A span (not the Badge div)
 * so it can sit inside a line of text. Renders nothing for an unknown provider.
 */
export function ProviderBadge({ provider, className }: { provider: AiProvider | string | null | undefined; className?: string }) {
  if (provider !== 'claude' && provider !== 'openai') return null;
  return (
    <span className={cn(badgeVariants({ variant: provider === 'openai' ? 'info' : 'neutral' }), className)} title={`Written by ${PROVIDER_LABEL[provider]}`}>
      {PROVIDER_LABEL[provider]}
    </span>
  );
}
