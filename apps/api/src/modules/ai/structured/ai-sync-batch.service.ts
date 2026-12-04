import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { AiJobService } from '../jobs/ai-job.service';
import { ClaudeRepository } from '../claude/claude.repository';
import { ClaudeContentService } from '../claude/claude-content.service';
import { ClaudeAltTextService, CLAUDE_ALT_BATCH_JOB_TYPE } from '../claude/claude-alt-text.service';
import { AI_SYNC_BATCH_JOB_TYPE, SYNC_BATCH_CHUNK, emptyTotals, type SyncBatchKind, type SyncBatchMeta } from './ai-sync-batch.runner';
import type { AiJobType } from '../jobs/ai-job.types';

const MAX_PRODUCTS = 1_000;

/**
 * Starts a content-pack or alt-text "batch" on OpenAI. It creates the same
 * kind of batch row the Claude path does (so the existing batch lists show
 * it, with provider "openai") and queues the first chunk; AiSyncBatchRunner
 * does the rest and closes the row. Drafts go to the review queue only.
 */
@Injectable()
export class AiSyncBatchService {
  constructor(
    private readonly jobs: AiJobService,
    private readonly repo: ClaudeRepository,
    private readonly content: ClaudeContentService,
    private readonly altText: ClaudeAltTextService,
  ) {}

  async submitContent(productIds: string[], opts: { userId?: string }) {
    const ids = [...new Set(productIds.map((s) => s.trim()).filter(Boolean))];
    if (!ids.length) throw new BadRequestException('No products given');
    if (ids.length > MAX_PRODUCTS) throw new BadRequestException(`At most ${MAX_PRODUCTS} products per batch`);
    const model = this.content.modelFor('openai');
    const reservedUsd = this.content.estimatePerProductUsd(model, { batch: false }) * ids.length;
    await this.content.assertWithinBudget(reservedUsd, 'openai');
    const job = await this.repo.createBatchJob({ batchId: `openai-sync:${randomUUID()}`, productIds: ids, model, reservedUsd, createdBy: opts.userId, provider: 'openai' });
    await this.queue(job.id, 'content_pack', ids, opts.userId);
    return { jobId: job.id, batchId: (job.metadata as { batchId: string }).batchId, provider: 'openai' as const, products: ids.length, skipped: [], reservedUsd: round(reservedUsd) };
  }

  async submitAltText(opts: { productIds?: string[]; limit?: number; userId?: string }) {
    const c = await this.altText.candidates(opts);
    if (!c.productIds.length) throw new BadRequestException('No images are waiting for alt text');
    await this.content.assertWithinBudget(c.estimatedUsd, 'openai');
    const job = await this.repo.createBatchJob({
      batchId: `openai-sync:${randomUUID()}`,
      productIds: c.productIds,
      model: c.model,
      reservedUsd: c.estimatedUsd,
      createdBy: opts.userId,
      provider: 'openai',
      jobType: CLAUDE_ALT_BATCH_JOB_TYPE,
      module: 'image',
      feature: 'alt_text',
      promptSlug: 'image.alt_text',
    });
    await this.queue(job.id, 'alt_text', c.productIds, opts.userId);
    return { jobId: job.id, batchId: (job.metadata as { batchId: string }).batchId, provider: 'openai' as const, products: c.productIds.length, images: c.images, reservedUsd: round(c.estimatedUsd) };
  }

  private async queue(batchJobId: string, kind: SyncBatchKind, ids: string[], userId?: string) {
    const meta: SyncBatchMeta = { batchJobId, kind, provider: 'openai', remaining: ids.slice(SYNC_BATCH_CHUNK), totals: emptyTotals() };
    await this.jobs.enqueue({
      jobType: AI_SYNC_BATCH_JOB_TYPE as AiJobType,
      module: kind === 'alt_text' ? 'image' : 'product',
      feature: kind === 'alt_text' ? 'alt_text_batch' : 'content_pack_batch',
      items: ids.slice(0, SYNC_BATCH_CHUNK).map((key) => ({ key, variables: {} })),
      maxAttempts: 1,
      metadata: meta as unknown as Record<string, unknown>,
      userId,
    });
  }
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
