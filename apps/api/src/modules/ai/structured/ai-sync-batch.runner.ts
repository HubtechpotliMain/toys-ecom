import { HttpException, Injectable, Logger } from '@nestjs/common';
import { AiPlatformRepository } from '../ai-platform.repository';
import { ClaudeRepository } from '../claude/claude.repository';
import { ClaudeContentService } from '../claude/claude-content.service';
import { ClaudeAltTextService } from '../claude/claude-alt-text.service';
import type { AiJobPayload } from '../jobs/ai-job.types';
import { classifyOpenAiError } from '../claude/alt-gallery/openai-errors';

/**
 * Job type for the queued OpenAI "batch": the content-pack and alt-text
 * batches that Claude runs on the Message Batches API run on OpenAI as
 * ordinary synchronous calls, a few products per BullMQ job.
 *
 * Why not the OpenAI Batch API: the alt-gallery engine already works this
 * way, each call then passes the per-provider spend cap before it is made
 * (a Batch API file is paid for as a whole), drafts appear as they are
 * written, and there is no second upload/poll/collect path to maintain.
 * The price is the standard rate instead of the 50% batch rate.
 */
export const AI_SYNC_BATCH_JOB_TYPE = 'ai_sync_batch';
export const SYNC_BATCH_CHUNK = 10;

export type SyncBatchKind = 'content_pack' | 'alt_text';

export interface SyncBatchMeta {
  /** The ai_jobs row the admin sees in the batch list (claude_content_batch / claude_alt_text_batch, provider openai). */
  batchJobId: string;
  kind: SyncBatchKind;
  provider: 'openai';
  remaining: string[];
  totals: SyncBatchTotals;
}

export interface SyncBatchTotals {
  succeeded: number;
  draftsWritten: number;
  images: number;
  failures: Array<{ productId: string; reason: string }>;
  costUsd: number;
}

export type SyncBatchOutcome = { next: (SyncBatchMeta & { productIds: string[] }) | null };

export function emptyTotals(): SyncBatchTotals {
  return { succeeded: 0, draftsWritten: 0, images: 0, failures: [], costUsd: 0 };
}

@Injectable()
export class AiSyncBatchRunner {
  private readonly logger = new Logger(AiSyncBatchRunner.name);

  constructor(
    private readonly jobs: AiPlatformRepository,
    private readonly claudeRepo: ClaudeRepository,
    private readonly content: ClaudeContentService,
    private readonly altText: ClaudeAltTextService,
  ) {}

  async run(data: AiJobPayload): Promise<SyncBatchOutcome> {
    const meta = data.metadata as unknown as SyncBatchMeta;
    const productIds = (data.items ?? []).map((i) => i.key);
    const totals: SyncBatchTotals = { ...emptyTotals(), ...meta.totals, failures: [...(meta.totals?.failures ?? [])] };
    const batch = await this.claudeRepo.findBatchJob(meta.batchJobId).catch(() => null);
    // Cancelled or already closed: stop quietly.
    if (!batch || batch.status !== 'submitted') {
      await this.jobs.updateJob(data.jobId, { status: 'cancelled', completedAt: new Date(), error: 'Batch is no longer running' });
      return { next: null };
    }

    let stop: string | null = null;
    if (meta.kind === 'content_pack') {
      for (const productId of productIds) {
        if (stop) break;
        try {
          const r = await this.content.generateOne(productId, { writeDrafts: true, trigger: 'batch', provider: 'openai', batchJobId: meta.batchJobId, userId: data.userId });
          totals.succeeded += 1;
          totals.draftsWritten += r.draftsWritten;
          totals.costUsd += r.costUsd;
        } catch (err) {
          stop = this.stopReason(err);
          totals.failures.push({ productId, reason: errorText(err) });
        }
      }
    } else {
      try {
        const r = await this.altText.runSample({ productIds, maxProducts: productIds.length, writeDrafts: true, provider: 'openai', batchJobId: meta.batchJobId, userId: data.userId });
        totals.succeeded += r.products;
        totals.images += r.images;
        totals.draftsWritten += r.draftsWritten ?? 0;
        totals.costUsd += r.costUsd;
        for (const x of r.results ?? []) if (x.error) totals.failures.push({ productId: x.productId, reason: x.error });
      } catch (err) {
        stop = this.stopReason(err) ?? errorText(err);
        for (const productId of productIds) totals.failures.push({ productId, reason: errorText(err) });
      }
    }

    totals.costUsd = Math.round(totals.costUsd * 10_000) / 10_000;
    await this.jobs.updateJob(data.jobId, { status: 'completed', progress: 100, processedItems: productIds.length, completedAt: new Date(), result: { ...totals } as Record<string, unknown> });
    await this.jobs.updateJob(meta.batchJobId, { processedItems: totals.succeeded, failedItems: totals.failures.length });

    const remaining = meta.remaining ?? [];
    if (stop || !remaining.length) {
      await this.claudeRepo.finishBatchJob(meta.batchJobId, stop ? 'failed' : 'collected', { provider: 'openai', ...totals, ...(stop ? { stoppedBecause: stop } : {}) }, { processed: totals.succeeded, failed: totals.failures.length });
      this.logger.log(JSON.stringify({ msg: 'ai_sync_batch.finished', batchJobId: meta.batchJobId, kind: meta.kind, stop, ...totals, failures: totals.failures.length }));
      return { next: null };
    }
    return { next: { ...meta, totals, productIds: remaining.slice(0, SYNC_BATCH_CHUNK), remaining: remaining.slice(SYNC_BATCH_CHUNK) } };
  }

  /** Spend cap, exhausted credit or a rejected key ends the whole run; other errors skip one product. */
  private stopReason(err: unknown): string | null {
    const status = err instanceof HttpException ? err.getStatus() : (err as { status?: number })?.status;
    if (status === 402 || status === 503) return errorText(err);
    const info = classifyOpenAiError(err);
    return info.kind === 'billing' || info.kind === 'auth' ? info.message : null;
  }
}

function errorText(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).slice(0, 300);
}
