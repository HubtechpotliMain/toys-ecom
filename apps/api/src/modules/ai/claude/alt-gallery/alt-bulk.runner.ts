import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../../../config/config.service';
import { AiPlatformRepository } from '../../ai-platform.repository';
import { PreparedImageCache } from '../../services/image-prepare';
import type { AiJobPayload } from '../../jobs/ai-job.types';
import { AltGalleryService, AltRunStop, type AltMode, type ProductAltResult } from './alt-gallery.service';

export interface AltJobMeta {
  runId: string;
  mode: AltMode;
  /** Chunks still to run after this one; the next job is created when this one ends. */
  nextChunks: string[][];
  chunkIndex: number;
  chunkCount: number;
}

export interface AltJobTotals {
  drafted: number;
  needsManual: number;
  skipped: number;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  products: Array<Pick<ProductAltResult, 'productId' | 'name' | 'status' | 'drafted' | 'needsManual' | 'costUsd' | 'error' | 'skipReason' | 'retried'>>;
}

export type AltNextJob = AltJobMeta & { productIds: string[] };
export type AltJobOutcome = { status: 'completed' | 'cancelled' | 'budget_reached' | 'failed'; next: AltNextJob | null };

/** Runs `items` with at most `limit` in flight; stops taking new work once `stop()` is true. */
export async function runPool<T>(items: T[], limit: number, worker: (item: T) => Promise<void>, stop: () => boolean): Promise<void> {
  let next = 0;
  const lanes = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (!stop() && next < items.length) {
      const item = items[next++]!;
      await worker(item);
    }
  });
  await Promise.all(lanes);
}

/**
 * Worker side of a bulk alt-text run (job type `bulk_image_alt`, 25 products
 * per job). Products run ALT_AI_CONCURRENCY at a time. Cancel is checked
 * before every product. A budget cap ends the job as `budget_reached`; a
 * billing or auth error ends it as `failed` and no further chunk is queued.
 * Re-running a product supersedes its undecided drafts, so retries never
 * duplicate drafts.
 */
@Injectable()
export class AltBulkRunner {
  private readonly logger = new Logger(AltBulkRunner.name);

  constructor(
    private readonly repo: AiPlatformRepository,
    private readonly engine: AltGalleryService,
    private readonly config: AppConfigService,
  ) {}

  async run(data: AiJobPayload, baseMeta: Record<string, unknown>): Promise<AltJobOutcome> {
    const jobId = data.jobId;
    const meta = baseMeta as unknown as AltJobMeta & Record<string, unknown>;
    const productIds = (data.items ?? []).map((i) => i.key);
    const cache = new PreparedImageCache();
    const totals: AltJobTotals = { drafted: 0, needsManual: 0, skipped: 0, costUsd: 0, inputTokens: 0, outputTokens: 0, products: [] };
    let processed = 0;
    let failed = 0;
    let stop: AltRunStop | null = null;
    let cancelled = false;

    const isCancelled = async () => {
      const [current] = await this.repo.findJobById(jobId);
      return current?.status === 'cancelled';
    };
    const save = () =>
      this.repo.updateJob(jobId, {
        processedItems: processed,
        failedItems: failed,
        progress: productIds.length ? Math.round(((processed + failed) / productIds.length) * 100) : 100,
        result: totals as unknown as Record<string, unknown>,
      });

    await runPool(
      productIds,
      this.config.ai.altConcurrency,
      async (productId) => {
        if (stop || cancelled) return;
        if (await isCancelled()) {
          cancelled = true;
          return;
        }
        try {
          const r = await this.engine.generateForProduct(productId, { mode: meta.mode ?? 'only_missing_or_weak', userId: data.userId, jobId, runId: meta.runId, cache });
          totals.drafted += r.drafted;
          totals.needsManual += r.needsManual;
          totals.skipped += r.status === 'skipped' ? 1 : 0;
          totals.costUsd = Math.round((totals.costUsd + r.costUsd) * 1e6) / 1e6;
          totals.inputTokens += r.inputTokens;
          totals.outputTokens += r.outputTokens;
          totals.products.push({ productId, name: r.name, status: r.status, drafted: r.drafted, needsManual: r.needsManual, costUsd: r.costUsd, error: r.error, skipReason: r.skipReason, retried: r.retried });
          if (r.status === 'failed') failed += 1;
          else processed += 1;
        } catch (err) {
          if (err instanceof AltRunStop) {
            stop = err;
            return;
          }
          failed += 1;
          totals.products.push({ productId, name: '', status: 'failed', drafted: 0, needsManual: 0, costUsd: 0, error: err instanceof Error ? err.message.slice(0, 300) : String(err), retried: false });
        }
        await save();
      },
      () => stop !== null || cancelled,
    );

    await save();
    const stopped = stop as AltRunStop | null;
    // A cancel that landed while the last products were running still wins.
    if (!cancelled && !stopped && (await isCancelled())) cancelled = true;
    if (cancelled) {
      this.logger.log(JSON.stringify({ msg: 'alt_job.cancelled', jobId, runId: meta.runId }));
      return { status: 'cancelled', next: null };
    }
    if (stopped) {
      const status = stopped.kind === 'budget_reached' || stopped.kind === 'spend_cap' ? 'budget_reached' : 'failed';
      await this.repo.updateJob(jobId, {
        status,
        error: stopped.message,
        completedAt: new Date(),
        metadata: { ...meta, stage: status, stopKind: stopped.kind },
      });
      this.logger.warn(JSON.stringify({ msg: 'alt_job.stopped', jobId, runId: meta.runId, kind: stopped.kind }));
      return { status, next: null };
    }
    await this.repo.updateJob(jobId, {
      status: failed && !processed ? 'failed' : 'completed',
      progress: 100,
      completedAt: new Date(),
      error: failed ? `${failed} of ${productIds.length} products failed` : null,
      metadata: { ...meta, stage: 'completed' },
    });
    const [nextIds, ...rest] = meta.nextChunks ?? [];
    return {
      status: 'completed',
      next: nextIds?.length
        ? { runId: meta.runId, mode: meta.mode, nextChunks: rest, chunkIndex: (meta.chunkIndex ?? 0) + 1, chunkCount: meta.chunkCount, productIds: nextIds }
        : null,
    };
  }
}
