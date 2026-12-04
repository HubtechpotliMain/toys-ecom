import { QUEUE_NAMES } from './constants';

/** Job handled by ClaudeAutomationService on the `seo` queue. */
export const CLAUDE_AUTO_DRAFT_JOB = 'claude:auto-draft';
/** Quiet period after the last save before a new product is drafted (the wizard saves in several steps). */
export const AUTO_DRAFT_DELAY_MS = 10 * 60 * 1000;

interface QueueLike {
  enabled: boolean;
  addJob(queue: typeof QUEUE_NAMES.SEO, name: string, data: Record<string, unknown>, opts?: Record<string, unknown>): Promise<unknown>;
}

/**
 * Schedules an automatic content draft for a product that was just written.
 *
 * Lives in `common` so the catalogue write path can call it without importing
 * the AI module. It only enqueues: the worker decides whether the product
 * qualifies (see decideAutoDraft) and whether the budget allows it.
 *
 * Off unless AI_CLAUDE_AUTO_DRAFT=true (the name predates the OpenAI option). Never throws. Repeated saves of one
 * product collapse into a single job because the job id is the product id.
 */
export function scheduleClaudeAutoDraft(queue: QueueLike | undefined, productId: string | undefined): boolean {
  if (!queue?.enabled || !productId) return false;
  if ((process.env.AI_CLAUDE_AUTO_DRAFT ?? '').toLowerCase() !== 'true') return false;
  // Either provider may write the draft (AI Settings picks which); at least one must be configured.
  const claudeReady = Boolean(process.env.ANTHROPIC_API_KEY) && (process.env.AI_CLAUDE_ENABLED ?? '').toLowerCase() === 'true';
  if (!claudeReady && !process.env.OPENAI_API_KEY) return false;
  void queue
    .addJob(
      QUEUE_NAMES.SEO,
      CLAUDE_AUTO_DRAFT_JOB,
      { productId },
      {
        delay: AUTO_DRAFT_DELAY_MS,
        jobId: `claude-auto-draft-${productId}`,
        attempts: 2,
        backoff: { type: 'exponential', delay: 60_000 },
        removeOnComplete: true,
        removeOnFail: true,
      },
    )
    .catch(() => undefined);
  return true;
}
