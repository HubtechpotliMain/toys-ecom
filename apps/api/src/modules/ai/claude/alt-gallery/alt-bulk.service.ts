import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { AiJobService } from '../../jobs/ai-job.service';
import { AltGalleryRepository, BULK_ALT_JOB_TYPE, type ProductGallery } from './alt-gallery.repository';
import { AltGalleryService, estimateGalleryUsd, type AltMode } from './alt-gallery.service';
import { altStatus, productAltStatus, weakReasons, type AltStatus } from './alt-quality';
import type { AltJobMeta, AltJobTotals } from './alt-bulk.runner';

/** Same chunk as Bulk AI SEO. */
export const ALT_CHUNK = 25;
export const ALT_UI_MAX = 100;
export const ALT_BACKEND_MAX = 500;
const CATALOGUE_SCAN_LIMIT = 3_000;

export interface CatalogueFilters {
  altStatus?: AltStatus | 'any';
  status?: string;
  categoryId?: string;
  brandId?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export type SkipReason = 'job_running' | 'draft_waiting' | 'no_images' | 'alt_good' | 'not_found';

interface ScopeInput {
  productIds?: string[];
  /** "Select all N matching": the catalogue filter instead of a list. */
  filters?: CatalogueFilters;
  mode?: AltMode;
}

function summarise(g: ProductGallery) {
  const alts = g.images.map((i) => i.currentAlt);
  const statuses = g.images.map((i) => altStatus(weakReasons(i.currentAlt, g.name, alts)));
  return {
    images: g.images.length,
    missing: statuses.filter((s) => s === 'missing').length,
    weak: statuses.filter((s) => s === 'weak').length,
    status: g.images.length ? productAltStatus(statuses) : ('missing' as AltStatus),
  };
}

/**
 * Admin side of bulk alt text: the catalogue list, the dry-run plan (no AI
 * calls) and starting / cancelling runs. A run is split into jobs of 25
 * products that run one after another (see AltBulkRunner).
 */
@Injectable()
export class AltBulkService {
  constructor(
    private readonly repo: AltGalleryRepository,
    private readonly engine: AltGalleryService,
    private readonly jobs: AiJobService,
  ) {}

  /** Products with their alt status; the status filter is computed in code from the real galleries. */
  /** Every product the filters select, in catalogue order, with its alt summary. */
  private async matching(f: CatalogueFilters) {
    const ids = await this.repo.filteredProductIds({ status: f.status ?? 'published', categoryId: f.categoryId, brandId: f.brandId, search: f.search, limit: CATALOGUE_SCAN_LIMIT });
    const galleries = await this.repo.galleries(ids, { withVariants: false });
    return ids
      .map((id) => galleries.get(id))
      .filter((g): g is ProductGallery => Boolean(g))
      .map((g) => ({ g, s: summarise(g) }))
      .filter(({ s }) => !f.altStatus || f.altStatus === 'any' || s.status === f.altStatus);
  }

  async catalogue(f: CatalogueFilters) {
    const pageSize = clamp(f.pageSize, 25, 100);
    const page = Math.max(1, Math.floor(Number(f.page) || 1));
    const all = await this.matching(f);
    const counts = { missing: 0, weak: 0, good: 0 };
    for (const { s } of all) counts[s.status] += 1;

    const slice = all.slice((page - 1) * pageSize, page * pageSize);
    const pageIds = slice.map(({ g }) => g.productId);
    const [withThumbs, stats] = await Promise.all([this.repo.galleries(pageIds), this.repo.draftStats(pageIds)]);
    return {
      total: all.length,
      page,
      pageSize,
      counts,
      items: slice.map(({ g, s }) => {
        const first = withThumbs.get(g.productId)?.images[0];
        const st = stats.get(g.productId);
        return {
          productId: g.productId,
          name: g.name,
          slug: g.slug,
          status: g.status,
          thumbnailUrl: first ? (first.variants.small ?? first.variants.thumbnail ?? first.url) : null,
          images: s.images,
          missing: s.missing,
          weak: s.weak,
          altStatus: s.status,
          pendingDrafts: st?.pending ?? 0,
          needsManual: st?.needsManual ?? 0,
          lastRunAt: st?.lastRunAt ?? null,
        };
      }),
    };
  }

  private async resolveIds(input: ScopeInput, max: number): Promise<string[]> {
    if (input.productIds?.length) return [...new Set(input.productIds)].slice(0, max);
    if (input.filters) return (await this.matching(input.filters)).slice(0, max).map(({ g }) => g.productId);
    throw new BadRequestException('Choose products or a filter');
  }

  /** Dry run: who would be processed, who is skipped and why, and what it should cost. No AI calls. */
  async plan(input: ScopeInput & { max?: number }) {
    const mode: AltMode = input.mode ?? 'only_missing_or_weak';
    const ids = await this.resolveIds(input, Math.min(input.max ?? ALT_BACKEND_MAX, ALT_BACKEND_MAX));
    const [galleries, running, stats, budget, prompt] = await Promise.all([
      this.repo.galleries(ids, { withVariants: false }),
      this.repo.productsInActiveJobs(),
      this.repo.draftStats(ids),
      this.engine.budget(),
      this.engine.systemPrompt(),
    ]);
    const model = budget.model ?? this.engine.model;
    const eligible: Array<{ productId: string; name: string; images: number; estimatedUsd: number }> = [];
    const skipped: Array<{ productId: string; name: string; reason: SkipReason }> = [];
    for (const id of ids) {
      const g = galleries.get(id);
      if (!g) {
        skipped.push({ productId: id, name: '', reason: 'not_found' });
        continue;
      }
      if (running.has(id)) skipped.push({ productId: id, name: g.name, reason: 'job_running' });
      else if ((stats.get(id)?.pending ?? 0) + (stats.get(id)?.needsManual ?? 0) > 0) skipped.push({ productId: id, name: g.name, reason: 'draft_waiting' });
      else if (!g.images.length) skipped.push({ productId: id, name: g.name, reason: 'no_images' });
      else {
        const n = this.engine.selectTargets(g, mode).length;
        if (!n) skipped.push({ productId: id, name: g.name, reason: 'alt_good' });
        else eligible.push({ productId: id, name: g.name, images: n, estimatedUsd: round(estimateGalleryUsd(model, n), 4) });
      }
    }
    const estimatedUsd = round(eligible.reduce((s, e) => s + e.estimatedUsd, 0), 4);
    const skipCounts: Record<string, number> = {};
    for (const s of skipped) skipCounts[s.reason] = (skipCounts[s.reason] ?? 0) + 1;
    return {
      mode,
      // The provider AI Settings selects for alt text, and its model and price.
      provider: budget.provider,
      model,
      effort: this.engine.effortFor(budget.provider),
      promptVersion: prompt.version,
      promptSource: prompt.source,
      enabled: this.engine.enabled,
      eligible,
      skipped,
      skipCounts,
      totals: { products: eligible.length, images: eligible.reduce((s, e) => s + e.images, 0), estimatedUsd, jobs: Math.ceil(eligible.length / ALT_CHUNK) },
      budget,
      fitsBudget: budget.remainingUsd === null || estimatedUsd <= budget.remainingUsd,
      note: 'Estimate assumes ~1,400 input tokens per photo (resized to 1024 px) and thinking at the configured effort; the real cost is logged per call.',
    };
  }

  /** Re-plans (so the confirmation always matches the data) and queues the first job of the run. */
  async start(input: ScopeInput & { userId?: string; fromUi?: boolean }) {
    this.engine.assertEnabled();
    const max = input.fromUi === false ? ALT_BACKEND_MAX : ALT_UI_MAX;
    const plan = await this.plan({ ...input, max });
    if (!plan.eligible.length) throw new BadRequestException('Nothing to do: every chosen product is skipped (see the plan)');
    if (!plan.fitsBudget) {
      throw new ConflictException(`This run needs about $${plan.totals.estimatedUsd} but only $${plan.budget.remainingUsd} of the alt-text budget is left`);
    }
    const ids = plan.eligible.map((e) => e.productId);
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += ALT_CHUNK) chunks.push(ids.slice(i, i + ALT_CHUNK));
    const runId = randomUUID();
    const [first, ...rest] = chunks;
    const meta: AltJobMeta = { runId, mode: plan.mode, nextChunks: rest, chunkIndex: 0, chunkCount: chunks.length };
    const job = await this.jobs.enqueue({
      jobType: BULK_ALT_JOB_TYPE,
      module: 'image',
      feature: 'alt_gallery',
      items: first!.map((key) => ({ key, variables: {} })),
      maxAttempts: 1,
      metadata: meta as unknown as Record<string, unknown>,
      userId: input.userId,
    });
    return { runId, firstJobId: job.id, products: ids.length, jobs: chunks.length, estimatedUsd: plan.totals.estimatedUsd };
  }

  /** Every run, newest first, with its jobs summed up for the progress strip. */
  async runs(limit = 10) {
    const rows = await this.repo.rows(sql`
      SELECT id, status, total_items, processed_items, failed_items, result, metadata, error, created_at, completed_at
      FROM ai_jobs WHERE job_type = ${BULK_ALT_JOB_TYPE}
      ORDER BY created_at DESC LIMIT 200`);
    const byRun = new Map<string, Array<Record<string, unknown>>>();
    for (const r of rows) {
      const runId = String((r.metadata as { runId?: string } | null)?.runId ?? r.id);
      byRun.set(runId, [...(byRun.get(runId) ?? []), r]);
    }
    return [...byRun.entries()].slice(0, limit).map(([runId, jobs]) => {
      const latest = jobs[0]!;
      const meta = (latest.metadata ?? {}) as Partial<AltJobMeta>;
      const sum = (k: keyof AltJobTotals) => jobs.reduce((s, j) => s + Number(((j.result ?? {}) as Partial<AltJobTotals>)[k] ?? 0), 0);
      const doneChunks = jobs.filter((j) => !['pending', 'processing'].includes(String(j.status))).length;
      const queuedProducts = (meta.nextChunks ?? []).reduce((s, c) => s + c.length, 0);
      return {
        runId,
        status: String(latest.status),
        error: (latest.error as string | null) ?? null,
        jobs: jobs.map((j) => ({ id: String(j.id), status: String(j.status), total: Number(j.total_items ?? 0), processed: Number(j.processed_items ?? 0), failed: Number(j.failed_items ?? 0) })),
        chunkCount: Number(meta.chunkCount ?? jobs.length),
        chunksDone: doneChunks,
        productsTotal: jobs.reduce((s, j) => s + Number(j.total_items ?? 0), 0) + (['pending', 'processing', 'completed'].includes(String(latest.status)) ? queuedProducts : 0),
        productsDone: jobs.reduce((s, j) => s + Number(j.processed_items ?? 0), 0),
        productsFailed: jobs.reduce((s, j) => s + Number(j.failed_items ?? 0), 0),
        imagesDrafted: sum('drafted'),
        needsManual: sum('needsManual'),
        inputTokens: sum('inputTokens'),
        outputTokens: sum('outputTokens'),
        costUsd: round(sum('costUsd'), 4),
        startedAt: jobs[jobs.length - 1]!.created_at,
        finishedAt: latest.completed_at ?? null,
      };
    });
  }

  /** Cancel a run: the running job stops before its next product and no further chunk is queued. */
  async cancelRun(runId: string) {
    const rows = await this.repo.rows(sql`
      SELECT id FROM ai_jobs WHERE job_type = ${BULK_ALT_JOB_TYPE} AND metadata->>'runId' = ${runId}
        AND status IN ('pending', 'processing')`);
    for (const r of rows) await this.jobs.cancel(String(r.id));
    return { runId, cancelledJobs: rows.length };
  }

  async spend() {
    const [budget, prompt, runs] = await Promise.all([this.engine.budget(), this.engine.systemPrompt(), this.runs(50)]);
    const products = budget.products;
    return {
      effort: this.engine.effortFor(budget.provider),
      enabled: this.engine.enabled,
      promptVersion: prompt.version,
      promptSource: prompt.source,
      ...budget,
      costPerProductUsd: products ? round(budget.usd / products, 4) : null,
      runs: runs.length,
    };
  }
}

function clamp(value: unknown, fallback: number, max: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), max) : fallback;
}

function round(n: number, dp = 2): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}
