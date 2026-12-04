import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import { DRIZZLE, QUEUE_NAMES } from '../../../common/constants';
import { softModuleInit } from '../../../common/utils/soft-module-init';
import { CLAUDE_AUTO_DRAFT_JOB } from '../../../common/claude-auto-draft';
import { AppConfigService } from '../../../config/config.service';
import { QueueService } from '../../../queue/queue.module';
import { ClaudeClientService } from './claude-client.service';
import { ClaudeContentService } from './claude-content.service';
import { ClaudeAltTextService } from './claude-alt-text.service';
import { ProviderSelectionService } from '../provider-selection/provider-selection.service';

export const CLAUDE_COLLECT_JOB = 'claude:collect-batches';
const COLLECT_EVERY_MS = 15 * 60 * 1000;

type Row = Record<string, unknown>;

export interface AutoDraftDecision {
  draft: boolean;
  reason: string;
}

/**
 * Whether a product should get an automatic content draft. Pure, so the
 * policy is testable:
 *  - never when the feature flag is off or the daily limit is reached;
 *  - only for a product that has the basics a writer needs (name, category,
 *    at least one image);
 *  - only when its description is missing or thin, so good content written
 *    by a person is never queued for replacement;
 *  - never twice: a product that already has drafts (waiting or decided) is
 *    left alone.
 */
export function decideAutoDraft(input: {
  enabled: boolean;
  draftedToday: number;
  dailyLimit: number;
  exists: boolean;
  hasName: boolean;
  hasCategory: boolean;
  imageCount: number;
  descriptionChars: number;
  existingDrafts: number;
}): AutoDraftDecision {
  if (!input.enabled) return { draft: false, reason: 'automatic drafting is switched off' };
  if (!input.exists) return { draft: false, reason: 'product no longer exists' };
  if (input.existingDrafts > 0) return { draft: false, reason: 'product already has AI drafts' };
  if (!input.hasName || !input.hasCategory) return { draft: false, reason: 'name or category not set yet' };
  if (input.imageCount < 1) return { draft: false, reason: 'no image uploaded yet' };
  if (input.descriptionChars >= 300) return { draft: false, reason: 'description already written' };
  if (input.draftedToday >= input.dailyLimit) return { draft: false, reason: `daily limit of ${input.dailyLimit} reached` };
  return { draft: true, reason: 'new product with a thin description' };
}

/**
 * Scheduled Claude work. Runs on the `seo` queue (whose worker ignores job
 * names it does not own); the `ai` queue's worker treats every job as an
 * AI-job row, so it cannot host these.
 *
 * Nothing here writes to a live product. Collecting a batch and drafting a
 * new product both end in the review queue.
 */
@Injectable()
export class ClaudeAutomationService implements OnModuleInit {
  private readonly logger = new Logger(ClaudeAutomationService.name);

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly queue: QueueService,
    private readonly config: AppConfigService,
    private readonly claude: ClaudeClientService,
    private readonly content: ClaudeContentService,
    private readonly altText: ClaudeAltTextService,
    private readonly selection: ProviderSelectionService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'ClaudeAutomationService', () => {
      if (!this.queue.enabled) return;
      this.queue.registerWorker<{ productId?: string }>(
        QUEUE_NAMES.SEO,
        async (job) => {
          if (job.name === CLAUDE_COLLECT_JOB) await this.collectBatches();
          else if (job.name === CLAUDE_AUTO_DRAFT_JOB && job.data.productId) await this.autoDraft(job.data.productId);
        },
        1,
      );
      if (this.claude.enabled) {
        void this.queue.addJob(QUEUE_NAMES.SEO, CLAUDE_COLLECT_JOB, {}, { repeat: { every: COLLECT_EVERY_MS }, jobId: 'claude-collect-batches' });
      }
    });
  }

  private async rows(query: ReturnType<typeof sql>): Promise<Row[]> {
    const res = (await this.drizzle.db.execute(query)) as unknown as Row[];
    return Array.isArray(res) ? res : [];
  }

  /** Collects every batch Anthropic has finished, so drafts appear without someone pressing "refresh". */
  async collectBatches(): Promise<{ checked: number; collected: number }> {
    if (!this.claude.enabled) return { checked: 0, collected: 0 };
    let checked = 0;
    let collected = 0;
    // Only Claude Message Batches are collected from Anthropic; queued OpenAI runs close themselves.
    const content = (await this.content.listBatches()).filter(
      (j) => j.status === 'submitted' && ((j.metadata ?? {}) as { provider?: string }).provider !== 'openai',
    );
    for (const job of content) {
      checked += 1;
      try {
        if ((await this.content.refreshBatch(job.id)).status === 'collected') collected += 1;
      } catch (err) {
        this.logger.warn(`Content batch ${job.id} not collected: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    for (const jobId of await this.altText.submittedBatchIds()) {
      checked += 1;
      try {
        if ((await this.altText.refreshBatch(jobId)).status === 'collected') collected += 1;
      } catch (err) {
        this.logger.warn(`Alt-text batch ${jobId} not collected: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (checked) this.logger.log(`Claude batches: ${checked} checked, ${collected} collected`);
    return { checked, collected };
  }

  /** Drafts content for one product if the policy allows it. Returns the decision either way. */
  async autoDraft(productId: string): Promise<AutoDraftDecision & { draftsWritten?: number }> {
    const [p] = await this.rows(sql`
      SELECT p.id, COALESCE(TRIM(p.name), '') <> '' AS has_name, p.category_id IS NOT NULL AS has_category,
        LENGTH(TRIM(regexp_replace(COALESCE(p.description, ''), '<[^>]+>', ' ', 'g'))) AS description_chars,
        (SELECT COUNT(*) FROM product_media pm WHERE pm.product_id = p.id AND pm.role <> 'video')::int AS images,
        (SELECT COUNT(*) FROM ai_generated_content d WHERE d.entity_type = 'product' AND d.entity_id = p.id
           AND d.prompt_version LIKE 'content_pack.%')::int AS drafts
      FROM products p WHERE p.id = ${productId}::uuid AND p.deleted_at IS NULL`);
    const [today] = await this.rows(sql`
      SELECT COUNT(*)::int AS n FROM ai_request_logs
      WHERE provider IN ('claude', 'openai') AND feature = 'content_pack' AND metadata->>'trigger' = 'auto'
        AND created_at >= date_trunc('day', now())`);

    const truthy = (v: unknown) => v === true || v === 't' || v === 'true';
    const decision = decideAutoDraft({
      // The draft is written by the provider AI Settings selects for content packs.
      enabled: this.config.ai.claudeAutoDraft && (this.selection.configured('claude') || this.selection.configured('openai')),
      draftedToday: Number(today?.n ?? 0),
      dailyLimit: this.config.ai.claudeAutoDraftDailyLimit,
      exists: Boolean(p),
      hasName: truthy(p?.has_name),
      hasCategory: truthy(p?.has_category),
      imageCount: Number(p?.images ?? 0),
      descriptionChars: Number(p?.description_chars ?? 0),
      existingDrafts: Number(p?.drafts ?? 0),
    });
    if (!decision.draft) {
      this.logger.debug(`Auto-draft skipped for ${productId}: ${decision.reason}`);
      return decision;
    }
    // generateOne checks the spend cap itself and throws 402 when it is reached.
    const result = await this.content.generateOne(productId, { writeDrafts: true, trigger: 'auto' });
    this.logger.log(`Auto-drafted ${productId} with ${result.provider}: ${result.draftsWritten} drafts, ${result.costUsd}`);
    return { ...decision, draftsWritten: result.draftsWritten };
  }
}
