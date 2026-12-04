import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { aiGeneratedContent, aiJobs, aiRequestLogs, products, type createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import type { AiProvider } from '../provider-selection/provider-selection.types';

export const CLAUDE_BATCH_JOB_TYPE = 'claude_content_batch';
/**
 * Batch rows use their own statuses. The AI job worker only claims rows in
 * 'pending', so a Claude batch can never be picked up and run by it.
 */
export type ClaudeBatchStatus = 'submitted' | 'collected' | 'cancelled' | 'failed';

@Injectable()
export class ClaudeRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  /** Every live (active, not deleted) product id: the catalogue backlog. */
  async activeProductIds(): Promise<string[]> {
    const rows = await this.db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.isActive, true), isNull(products.deletedAt)))
      .orderBy(asc(products.createdAt));
    return rows.map((r) => r.id);
  }

  /**
   * Search phrases staff saved in SEO Engine → Keywords for this product and
   * its category. Primary phrases first. Empty when none, or when the table is
   * missing (it comes from migration 0031, which production once skipped).
   */
  async targetPhrases(productId: string, categoryId?: string | null): Promise<{ primary: string[]; others: string[] }> {
    try {
      const rows = (await this.db.execute(sql`
        SELECT keyword, is_primary, entity_type FROM seo_keywords
        WHERE (entity_type = 'product' AND entity_id = ${productId}::uuid)
           ${categoryId ? sql`OR (entity_type = 'category' AND entity_id = ${categoryId}::uuid)` : sql``}
        ORDER BY (entity_type = 'product') DESC, is_primary DESC, created_at LIMIT 40`)) as unknown as Array<Record<string, unknown>>;
      return splitTargetPhrases(Array.isArray(rows) ? rows : []);
    } catch {
      return { primary: [], others: [] };
    }
  }

  /** USD recorded for every call to this provider so far (sync calls and collected batches). */
  async recordedSpendUsd(provider: AiProvider = 'claude'): Promise<number> {
    const [row] = await this.db
      .select({ total: sql<string>`coalesce(sum(${aiRequestLogs.estimatedCost}), 0)` })
      .from(aiRequestLogs)
      .where(eq(aiRequestLogs.provider, provider));
    return Number(row?.total ?? 0);
  }

  /** USD reserved by this provider's batches that were submitted but not yet collected (no provider = Claude). */
  async reservedSpendUsd(provider: AiProvider = 'claude'): Promise<number> {
    const [row] = await this.db
      .select({
        total: sql<string>`coalesce(sum((${aiJobs.metadata}->>'reservedUsd')::numeric), 0)`,
      })
      .from(aiJobs)
      .where(
        and(
          inArray(aiJobs.jobType, [CLAUDE_BATCH_JOB_TYPE, 'claude_alt_text_batch']),
          inArray(aiJobs.status, ['submitted', 'collecting']),
          sql`coalesce(${aiJobs.metadata}->>'provider', 'claude') = ${provider}`,
        ),
      );
    return Number(row?.total ?? 0);
  }

  logCall(row: {
    correlationId: string;
    /** The provider that actually answered; defaults to Claude. */
    provider?: AiProvider;
    /** Defaults to the content-pack task, which most Claude calls are. */
    module?: string;
    promptSlug?: string | null;
    feature: string;
    model: string;
    status: 'success' | 'error' | 'refused';
    latencyMs?: number;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    userId?: string;
    error?: string;
    metadata: Record<string, unknown>;
  }) {
    return this.db.insert(aiRequestLogs).values({
      correlationId: row.correlationId,
      module: row.module ?? 'product',
      feature: row.feature,
      promptSlug: row.promptSlug === undefined ? 'product.content_pack' : row.promptSlug,
      provider: row.provider ?? 'claude',
      model: row.model,
      status: row.status,
      latencyMs: row.latencyMs,
      promptTokens: row.inputTokens,
      completionTokens: row.outputTokens,
      totalTokens: row.inputTokens + row.outputTokens,
      estimatedCost: row.costUsd.toFixed(6),
      userId: row.userId,
      error: row.error?.slice(0, 2000),
      metadata: row.metadata,
    });
  }

  async createBatchJob(input: {
    batchId: string;
    productIds: string[];
    model: string;
    reservedUsd: number;
    createdBy?: string;
    /** Absent for Claude Message Batches; 'openai' for a queued sync run. */
    provider?: AiProvider;
    jobType?: string;
    module?: string;
    feature?: string;
    promptSlug?: string;
  }) {
    const [row] = await this.db
      .insert(aiJobs)
      .values({
        jobType: input.jobType ?? CLAUDE_BATCH_JOB_TYPE,
        status: 'submitted',
        module: input.module ?? 'product',
        feature: input.feature ?? 'content_pack',
        promptSlug: input.promptSlug ?? 'product.content_pack',
        totalItems: input.productIds.length,
        createdBy: input.createdBy,
        payload: { productIds: input.productIds },
        metadata: {
          batchId: input.batchId,
          model: input.model,
          reservedUsd: Number(input.reservedUsd.toFixed(4)),
          ...(input.provider ? { provider: input.provider } : {}),
          submittedAt: new Date().toISOString(),
        },
      })
      .returning();
    return row!;
  }

  async findBatchJob(jobId: string) {
    const [row] = await this.db
      .select()
      .from(aiJobs)
      .where(and(eq(aiJobs.id, jobId), eq(aiJobs.jobType, CLAUDE_BATCH_JOB_TYPE)))
      .limit(1);
    return row ?? null;
  }

  listBatchJobs(limit = 20) {
    return this.db
      .select()
      .from(aiJobs)
      .where(eq(aiJobs.jobType, CLAUDE_BATCH_JOB_TYPE))
      .orderBy(desc(aiJobs.createdAt))
      .limit(limit);
  }

  /**
   * Moves a batch out of 'submitted' exactly once. Returns null when another
   * request already did (so results are never written twice).
   */
  async finishBatchJob(
    jobId: string,
    status: Exclude<ClaudeBatchStatus, 'submitted'>,
    result: Record<string, unknown>,
    counts: { processed: number; failed: number },
  ) {
    const [row] = await this.db
      .update(aiJobs)
      .set({
        status,
        result,
        processedItems: counts.processed,
        failedItems: counts.failed,
        progress: 100,
        completedAt: new Date(),
        updatedAt: new Date(),
        metadata: sql`${aiJobs.metadata} || jsonb_build_object('reservedUsd', 0)`,
      })
      .where(and(eq(aiJobs.id, jobId), eq(aiJobs.status, 'submitted')))
      .returning();
    return row ?? null;
  }

  /**
   * Writes one draft per field. Older undecided drafts of the same field are
   * marked superseded so the review queue only ever shows the newest one.
   */
  async insertDrafts(
    drafts: Array<{
      productId: string;
      contentType: string;
      content: string;
      model: string;
      promptVersion: string;
      tokenCount?: number;
    }>,
    provider: AiProvider = 'claude',
  ) {
    if (!drafts.length) return [];
    const byProduct = new Map<string, string[]>();
    for (const d of drafts) byProduct.set(d.productId, [...(byProduct.get(d.productId) ?? []), d.contentType]);
    const rows = await this.db.transaction(async (tx) => {
      for (const [productId, types] of byProduct) {
        await tx
          .update(aiGeneratedContent)
          .set({ status: 'superseded', updatedAt: new Date() })
          .where(
            and(
              eq(aiGeneratedContent.entityType, 'product'),
              eq(aiGeneratedContent.entityId, productId),
              eq(aiGeneratedContent.status, 'draft'),
              inArray(aiGeneratedContent.contentType, types),
            ),
          );
      }
      return tx
        .insert(aiGeneratedContent)
        .values(
          drafts.map((d) => ({
            entityType: 'product',
            entityId: d.productId,
            contentType: d.contentType,
            content: d.content,
            status: 'draft',
            model: d.model.slice(0, 50),
            promptVersion: d.promptVersion.slice(0, 20),
            tokenCount: d.tokenCount,
          })),
        )
        .returning({ id: aiGeneratedContent.id });
    });
    await tagDraftProvider(this.db, rows.map((r) => r.id), provider);
    return rows;
  }

  listDraftsForProducts(productIds: string[]) {
    if (!productIds.length) return Promise.resolve([]);
    return this.db
      .select()
      .from(aiGeneratedContent)
      .where(
        and(
          eq(aiGeneratedContent.entityType, 'product'),
          inArray(aiGeneratedContent.entityId, productIds),
          eq(aiGeneratedContent.status, 'draft'),
        ),
      );
  }

  /** Products that have at least one undecided Claude draft, newest first. */
  async productsWithDrafts(limit: number, offset: number) {
    const rows = await this.db
      .select({
        productId: aiGeneratedContent.entityId,
        latest: sql<string>`max(${aiGeneratedContent.createdAt})`,
        drafts: sql<number>`count(*)::int`,
      })
      .from(aiGeneratedContent)
      .where(
        and(
          eq(aiGeneratedContent.entityType, 'product'),
          eq(aiGeneratedContent.status, 'draft'),
          sql`${aiGeneratedContent.promptVersion} like 'content_pack.%'`,
        ),
      )
      .groupBy(aiGeneratedContent.entityId)
      .orderBy(sql`max(${aiGeneratedContent.createdAt}) desc`)
      .limit(limit)
      .offset(offset);
    return rows;
  }
}

/** Cleans and caps staff keywords before they reach a prompt: short plain phrases only, no duplicates. */
export function splitTargetPhrases(rows: Array<Record<string, unknown>>): { primary: string[]; others: string[] } {
  const seen = new Set<string>();
  const primary: string[] = [];
  const others: string[] = [];
  for (const r of rows) {
    const phrase = String(r.keyword ?? '').replace(/[^\p{L}\p{N}\s&'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    const key = phrase.toLowerCase();
    if (phrase.length < 3 || seen.has(key)) continue;
    seen.add(key);
    const isPrimary = r.is_primary === true || r.is_primary === 't' || r.is_primary === 'true';
    if (isPrimary && primary.length < 2) primary.push(phrase);
    else if (others.length < 6) others.push(phrase);
  }
  return { primary, others };
}

let providerColumnMissing = false;

/**
 * Records which provider wrote these drafts (ai_generated_content.provider,
 * migration 0100). Done as a separate statement, outside the insert, so a
 * database that has not run 0100 yet still saves the drafts: the column is
 * deliberately not in the Drizzle schema, which would add it to every INSERT.
 */
export async function tagDraftProvider(
  db: { execute: (q: ReturnType<typeof sql>) => Promise<unknown> },
  ids: string[],
  provider: AiProvider,
): Promise<void> {
  if (!ids.length || providerColumnMissing) return;
  try {
    await db.execute(
      sql`update ai_generated_content set provider = ${provider} where id in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})`,
    );
  } catch (err) {
    if (/column .*provider.* does not exist/i.test(err instanceof Error ? err.message : String(err))) {
      providerColumnMissing = true;
      console.warn('[claude.repository] ai_generated_content.provider is missing; run migration 0100. Drafts are saved without a provider.');
      return;
    }
    throw err;
  }
}
