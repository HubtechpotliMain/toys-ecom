import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { sql } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { AppConfigService } from '../../../config/config.service';
import { ClaudeClientService } from './claude-client.service';
import { ClaudeContentService } from './claude-content.service';
import { ClaudeRepository } from './claude.repository';
import { claudeCostUsd, usageFromSdk, BATCH_MULTIPLIER } from './claude-pricing';
import { ALT_TEXT_PROMPT_VERSION, ALT_TEXT_SYSTEM, AltTextSchema, altTextUserText, type AltTextFacts, type CheckedAlt } from './alt-text.task';
import { ALT_DRAFT_ENTITY, ALT_DRAFT_TYPE, parseAltTextAnswer, writeAltTextDrafts } from './claude-alt-text.io';
import { StructuredAiService } from '../structured/structured-ai.service';
import { ProviderSelectionService } from '../provider-selection/provider-selection.service';
import { asMessageLike, fromClaudeParams } from '../structured/structured-ai.types';
import { openAiPriceFor } from '../cost/openai-pricing';
import type { AiProvider } from '../provider-selection/provider-selection.types';

export const CLAUDE_ALT_BATCH_JOB_TYPE = 'claude_alt_text_batch';
export { ALT_DRAFT_ENTITY, ALT_DRAFT_TYPE };
const DRAFT_ENTITY = ALT_DRAFT_ENTITY;
const DRAFT_TYPE = ALT_DRAFT_TYPE;
/** Photos per request. More than this and one bad photo costs a large retry. */
const IMAGES_PER_REQUEST = 8;
const MAX_TOKENS = 4_000;
/** Planning figures for the spend reservation; replaced by measured usage when results are collected. */
const EST_TOKENS_PER_IMAGE = 1_600;
const EST_OUTPUT_PER_IMAGE = 90;
const EST_OVERHEAD_TOKENS = 700;
const MAX_BATCH_PRODUCTS = 1_000;
const PLACEHOLDER_BRANDS = ['generic', 'unbranded', 'no brand', 'none', 'n/a', 'na', 'other', 'others', 'unknown'];

type Row = Record<string, unknown>;
type BatchRequest = Parameters<Anthropic['messages']['batches']['create']>[0]['requests'][number];

interface ProductImages {
  productId: string;
  name: string;
  brand: string | null;
  category: string | null;
  images: Array<{ assetId: string; url: string }>;
}

@Injectable()
export class ClaudeAltTextService {
  private readonly logger = new Logger(ClaudeAltTextService.name);
  private jsonSchema: Record<string, unknown> | null = null;

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly claude: ClaudeClientService,
    private readonly content: ClaudeContentService,
    private readonly repo: ClaudeRepository,
    private readonly structuredAi: StructuredAiService,
    private readonly selection: ProviderSelectionService,
    private readonly config: AppConfigService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  private async rows(query: ReturnType<typeof sql>): Promise<Row[]> {
    const res = (await this.db.execute(query)) as unknown as Row[];
    return Array.isArray(res) ? res : [];
  }

  private get model(): string {
    return this.claude.models.vision;
  }

  /** The model a provider uses for this engine. */
  modelFor(provider: AiProvider): string {
    return provider === 'openai' ? this.config.ai.openaiTasks.tasks.alt_text.model : this.model;
  }

  /**
   * Gallery images of published products that have no alt text and no draft
   * waiting. Existing alt text is never a candidate: it is preserved.
   */
  async backlog(): Promise<{ images: number; products: number; draftsWaiting: number }> {
    const [row] = await this.rows(sql`
      SELECT COUNT(*)::int AS images, COUNT(DISTINCT pm.product_id)::int AS products
      FROM product_media pm
      JOIN products p ON p.id = pm.product_id
      JOIN media_assets ma ON ma.id = pm.asset_id
      WHERE ${this.candidateWhere()}`);
    const [drafts] = await this.rows(sql`
      SELECT COUNT(*)::int AS n FROM ai_generated_content
      WHERE entity_type = ${DRAFT_ENTITY} AND content_type = ${DRAFT_TYPE} AND status = 'draft'`);
    return { images: Number(row?.images ?? 0), products: Number(row?.products ?? 0), draftsWaiting: Number(drafts?.n ?? 0) };
  }

  private candidateWhere() {
    return sql`p.status = 'published' AND p.deleted_at IS NULL
      AND pm.role <> 'video' AND ma.mime_type LIKE 'image/%' AND ma.trashed_at IS NULL
      AND ma.public_url LIKE 'https://%'
      AND COALESCE(TRIM(ma.alt_text), '') = ''
      AND NOT EXISTS (
        SELECT 1 FROM ai_generated_content d
        WHERE d.entity_type = ${DRAFT_ENTITY} AND d.entity_id = ma.id
          AND d.content_type = ${DRAFT_TYPE} AND d.status = 'draft')`;
  }

  /** Products with images still to do. `productIds` narrows it; otherwise the oldest backlog first. */
  private async loadProducts(opts: { productIds?: string[]; limit: number }): Promise<ProductImages[]> {
    const ids = opts.productIds?.length ? sql`AND p.id IN (${sql.join(opts.productIds.map((id) => sql`${id}::uuid`), sql`, `)})` : sql``;
    const rows = await this.rows(sql`
      WITH picked AS (
        SELECT DISTINCT p.id, p.created_at FROM product_media pm
        JOIN products p ON p.id = pm.product_id
        JOIN media_assets ma ON ma.id = pm.asset_id
        WHERE ${this.candidateWhere()} ${ids}
        ORDER BY p.created_at, p.id
        LIMIT ${opts.limit}
      )
      SELECT p.id AS product_id, p.name, b.name AS brand, c.name AS category, ma.id AS asset_id, ma.public_url
      FROM picked
      JOIN products p ON p.id = picked.id
      JOIN product_media pm ON pm.product_id = p.id
      JOIN media_assets ma ON ma.id = pm.asset_id
      LEFT JOIN brands b ON b.id = p.brand_id
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE ${this.candidateWhere()}
      ORDER BY p.created_at, p.id, pm.sort_order, ma.id`);

    const byProduct = new Map<string, ProductImages>();
    for (const r of rows) {
      const productId = String(r.product_id);
      const brand = r.brand ? String(r.brand).trim() : null;
      const entry =
        byProduct.get(productId) ??
        ({
          productId,
          name: String(r.name ?? ''),
          brand: brand && !PLACEHOLDER_BRANDS.includes(brand.toLowerCase()) ? brand : null,
          category: r.category ? String(r.category) : null,
          images: [],
        } satisfies ProductImages);
      // One asset can be attached twice (two roles); describe it once.
      if (!entry.images.some((i) => i.assetId === String(r.asset_id))) {
        entry.images.push({ assetId: String(r.asset_id), url: String(r.public_url) });
      }
      byProduct.set(productId, entry);
    }
    return [...byProduct.values()];
  }

  /** Splits a product's photos into requests of at most IMAGES_PER_REQUEST. */
  private chunks(p: ProductImages): Array<{ key: string; facts: AltTextFacts; urls: string[] }> {
    const out: Array<{ key: string; facts: AltTextFacts; urls: string[] }> = [];
    for (let i = 0; i < p.images.length; i += IMAGES_PER_REQUEST) {
      const slice = p.images.slice(i, i + IMAGES_PER_REQUEST);
      out.push({
        // custom_id allows only [a-zA-Z0-9_-], up to 64 characters.
        key: `${p.productId}_${i / IMAGES_PER_REQUEST}`,
        facts: { productName: p.name, brand: p.brand, category: p.category, images: slice.map((img, n) => ({ index: n + 1, assetId: img.assetId })) },
        urls: slice.map((img) => img.url),
      });
    }
    return out;
  }

  private requestParams(facts: AltTextFacts, urls: string[]): Anthropic.MessageCreateParamsNonStreaming {
    this.jsonSchema ??= zodOutputFormat(AltTextSchema).schema as Record<string, unknown>;
    const content: Anthropic.ContentBlockParam[] = [{ type: 'text', text: altTextUserText(facts) }];
    urls.forEach((url, n) => {
      content.push({ type: 'text', text: `Photo ${n + 1}:` });
      content.push({ type: 'image', source: { type: 'url', url } });
    });
    return {
      model: this.model,
      max_tokens: MAX_TOKENS,
      system: [{ type: 'text', text: ALT_TEXT_SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content }],
      output_config: { format: { type: 'json_schema', schema: this.jsonSchema } },
    };
  }

  private estimateUsd(imageCount: number, requestCount: number, batch: boolean, model = this.model): number {
    const inputTokens = imageCount * EST_TOKENS_PER_IMAGE + requestCount * EST_OVERHEAD_TOKENS;
    const outputTokens = imageCount * EST_OUTPUT_PER_IMAGE + requestCount * 60;
    if (!/^claude/i.test(model)) {
      const p = openAiPriceFor(model);
      return p ? (inputTokens * p.input + outputTokens * p.output) / 1_000_000 : 0;
    }
    return claudeCostUsd(model, { inputTokens, outputTokens, cacheReadTokens: 0, cacheWriteTokens: 0 }, { batch });
  }

  /** Products and photos a queued OpenAI run would cover, and its estimate at the OpenAI rate. */
  async candidates(opts: { productIds?: string[]; limit?: number }) {
    const products = await this.loadProducts({ productIds: opts.productIds, limit: clamp(opts.limit, 100, MAX_BATCH_PRODUCTS) });
    const images = products.reduce((n, p) => n + p.images.length, 0);
    const requests = products.reduce((n, p) => n + this.chunks(p).length, 0);
    return { productIds: products.map((p) => p.productId), images, model: this.modelFor('openai'), estimatedUsd: this.estimateUsd(images, requests, false, this.modelFor('openai')) };
  }

  /** What a run would cost, without sending anything. */
  async plan(opts: { productIds?: string[]; limit?: number }) {
    const products = await this.loadProducts({ productIds: opts.productIds, limit: clamp(opts.limit, 50, MAX_BATCH_PRODUCTS) });
    const images = products.reduce((n, p) => n + p.images.length, 0);
    const requests = products.reduce((n, p) => n + this.chunks(p).length, 0);
    // The provider AI Settings selects now; OpenAI runs are queued sync calls (standard rate).
    const provider = await this.selection.resolve('alt_text').then((r) => r.provider, () => this.selection.selectedFor('alt_text'));
    const model = this.modelFor(provider);
    const estimatedUsd = this.estimateUsd(images, requests, provider === 'claude', model);
    const budget = await this.content.budget(provider);
    return {
      provider,
      model,
      products: products.length,
      images,
      requests,
      estimatedUsd: round(estimatedUsd),
      perImageUsd: images ? round(estimatedUsd / images, 5) : 0,
      budget,
      fitsBudget: budget.remainingUsd === null || estimatedUsd <= budget.remainingUsd,
      note: provider === 'openai' ? `Estimate assumes about ${EST_TOKENS_PER_IMAGE} input tokens per photo at the OpenAI standard rate; the run is queued product by product.` : `Estimate assumes about ${EST_TOKENS_PER_IMAGE} input tokens per photo at the Batch API rate (${BATCH_MULTIPLIER * 100}% of list price). The real cost is recorded from usage when results are collected.`,
    };
  }

  /**
   * A small synchronous run, for the evaluation sample. Processes up to
   * `maxProducts` products now and returns what was written so a person can
   * judge accuracy and cost before any larger batch.
   */
  async runSample(opts: { productIds?: string[]; maxProducts?: number; writeDrafts: boolean; userId?: string; provider?: AiProvider; batchJobId?: string }) {
    const products = await this.loadProducts({ productIds: opts.productIds, limit: clamp(opts.maxProducts, 8, 15) });
    if (!products.length) return { products: 0, images: 0, costUsd: 0, results: [], note: 'No images are waiting for alt text.' };

    const results: Array<{ productId: string; name: string; images: Array<CheckedAlt & { assetId: string; url: string }>; error?: string }> = [];
    let costUsd = 0;
    let images = 0;
    let draftsWritten = 0;

    for (const p of products) {
      const entry: (typeof results)[number] = { productId: p.productId, name: p.name, images: [] };
      for (const chunk of this.chunks(p)) {
        let provider: AiProvider = opts.provider ?? 'claude';
        let correlationId = randomUUID();
        let started = Date.now();
        try {
          const { value: res, provider: used } = await this.structuredAi.run(
            'alt_text',
            async (prov, client) => {
              provider = prov;
              correlationId = randomUUID();
              started = Date.now();
              await this.content.assertWithinBudget(this.estimateUsd(chunk.urls.length, 1, false, this.modelFor(prov)), prov);
              const params = this.requestParams(chunk.facts, chunk.urls);
              return client.generate({ ...fromClaudeParams(params), task: 'alt_text', schemaName: 'alt_text', openaiModel: prov === 'openai' ? this.modelFor(prov) : undefined });
            },
            { provider: opts.provider, onFailedAttempt: (prov, err) => this.logFailure(prov, correlationId, started, p.productId, chunk.urls.length, opts.userId, err) },
          );
          costUsd += res.costUsd;
          await this.repo.logCall({
            correlationId,
            provider: used,
            module: 'image',
            promptSlug: 'image.alt_text',
            feature: opts.batchJobId ? 'alt_text_batch' : 'alt_text',
            model: res.model,
            status: res.stop === 'refusal' ? 'refused' : 'success',
            latencyMs: res.latencyMs,
            inputTokens: res.usage.inputTokens,
            outputTokens: res.usage.outputTokens,
            costUsd: res.costUsd,
            userId: opts.userId,
            metadata: { productId: p.productId, images: chunk.urls.length, promptVersion: ALT_TEXT_PROMPT_VERSION, batch: false, ...(opts.batchJobId ? { jobId: opts.batchJobId } : {}) },
          });
          const checked = parseAltTextAnswer(asMessageLike(res), chunk.facts);
          images += checked.length;
          if (opts.writeDrafts) draftsWritten += await writeAltTextDrafts(this.db, p.productId, chunk.facts, checked, { model: res.model, provider: used });
          for (const c of checked) {
            const n = c.index - 1;
            entry.images.push({ ...c, assetId: chunk.facts.images[n]?.assetId ?? '', url: chunk.urls[n] ?? '' });
          }
        } catch (err) {
          entry.error = (err instanceof Error ? err.message : String(err)).slice(0, 300);
          // A spend-cap refusal or an exhausted/rejected provider ends the run; anything else moves on.
          const status = (err as { status?: number; getStatus?: () => number })?.getStatus?.() ?? (err as { status?: number })?.status;
          if (status === 402 || status === 503) throw err;
        }
      }
      results.push(entry);
    }

    const flagged = results.flatMap((r) => r.images).filter((i) => i.flags.length > 0).length;
    return {
      model: this.modelFor(opts.provider ?? 'claude'),
      products: products.length,
      images,
      flagged,
      draftsWritten,
      costUsd: round(costUsd, 4),
      perImageUsd: images ? round(costUsd / images, 5) : 0,
      results,
    };
  }

  /** Submit a Message Batch over the backlog (or the given products). Drafts appear when it is collected. */
  async submitBatch(opts: { productIds?: string[]; limit?: number; userId?: string }) {
    const products = await this.loadProducts({ productIds: opts.productIds, limit: clamp(opts.limit, 100, MAX_BATCH_PRODUCTS) });
    if (!products.length) throw new BadRequestException('No images are waiting for alt text');

    const requests: BatchRequest[] = [];
    const index: Record<string, { productId: string; assetIds: string[] }> = {};
    let images = 0;
    for (const p of products) {
      for (const chunk of this.chunks(p)) {
        requests.push({ custom_id: chunk.key, params: this.requestParams(chunk.facts, chunk.urls) });
        index[chunk.key] = { productId: p.productId, assetIds: chunk.facts.images.map((i) => i.assetId) };
        images += chunk.urls.length;
      }
    }
    const reservedUsd = this.estimateUsd(images, requests.length, true);
    await this.content.assertWithinBudget(reservedUsd);

    const batch = await this.claude.sdk().messages.batches.create({ requests });
    const [job] = await this.rows(sql`
      INSERT INTO ai_jobs (job_type, status, module, feature, prompt_slug, total_items, created_by, payload, metadata)
      VALUES (${CLAUDE_ALT_BATCH_JOB_TYPE}, 'submitted', 'image', 'alt_text', 'image.alt_text', ${images},
              ${opts.userId ?? null}, ${JSON.stringify({ index })}::jsonb,
              ${JSON.stringify({ batchId: batch.id, model: this.model, reservedUsd: Number(reservedUsd.toFixed(4)), submittedAt: new Date().toISOString() })}::jsonb)
      RETURNING id`);
    this.logger.log(`Claude alt-text batch ${batch.id}: ${images} images across ${products.length} products`);
    return { jobId: String(job?.id), batchId: batch.id, products: products.length, images, requests: requests.length, reservedUsd: round(reservedUsd) };
  }

  /** Check a batch and, once it has ended, write its results as drafts exactly once. */
  async refreshBatch(jobId: string) {
    const [job] = await this.rows(sql`SELECT id, status, payload, metadata, result FROM ai_jobs WHERE id = ${jobId}::uuid AND job_type = ${CLAUDE_ALT_BATCH_JOB_TYPE} LIMIT 1`);
    if (!job) throw new NotFoundException('Alt-text batch not found');
    const meta = (job.metadata ?? {}) as { batchId?: string; model?: string };
    if (!meta.batchId) throw new ConflictException('Job has no batch id');
    if (job.status !== 'submitted') return { jobId, status: String(job.status), result: job.result };
    // A queued OpenAI run writes drafts as it goes and closes its own row.
    if ((meta as { provider?: string }).provider === 'openai') return { jobId, status: 'submitted', provider: 'openai', processing: 'in_progress' };

    const sdk = this.claude.sdk();
    const batch = await sdk.messages.batches.retrieve(meta.batchId);
    if (batch.processing_status !== 'ended') {
      return { jobId, status: 'submitted', processing: batch.processing_status, counts: batch.request_counts };
    }

    // Claim the job first so two collectors can never both write drafts.
    const claimed = await this.rows(sql`
      UPDATE ai_jobs SET status = 'collecting', updated_at = now()
      WHERE id = ${jobId}::uuid AND status = 'submitted' RETURNING id`);
    if (!claimed.length) return { jobId, status: 'collected', note: 'Already being collected by another request' };

    const index = ((job.payload ?? {}) as { index?: Record<string, { productId: string; assetIds: string[] }> }).index ?? {};
    const model = meta.model ?? this.model;
    const failures: Array<{ key: string; reason: string }> = [];
    let written = 0;
    let flagged = 0;
    let costUsd = 0;
    let images = 0;

    for await (const entry of await sdk.messages.batches.results(meta.batchId)) {
      const target = index[entry.custom_id];
      if (!target) continue;
      if (entry.result.type !== 'succeeded') {
        failures.push({ key: entry.custom_id, reason: entry.result.type });
        continue;
      }
      const message = entry.result.message;
      const usage = usageFromSdk(message.usage);
      const cost = claudeCostUsd(model, usage, { batch: true });
      costUsd += cost;
      await this.repo.logCall({
        correlationId: `${meta.batchId}:${entry.custom_id}`.slice(0, 64),
        module: 'image',
        promptSlug: 'image.alt_text',
        feature: 'alt_text_batch',
        model: message.model ?? model,
        status: message.stop_reason === 'refusal' ? 'refused' : 'success',
        inputTokens: usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens,
        outputTokens: usage.outputTokens,
        costUsd: cost,
        metadata: { productId: target.productId, images: target.assetIds.length, batchId: meta.batchId, jobId, batch: true, promptVersion: ALT_TEXT_PROMPT_VERSION },
      });
      try {
        const facts: AltTextFacts = { productName: '', brand: null, category: null, images: target.assetIds.map((assetId, n) => ({ index: n + 1, assetId })) };
        const [p] = await this.rows(sql`SELECT name FROM products WHERE id = ${target.productId}::uuid`);
        facts.productName = String(p?.name ?? '');
        const checked = parseAltTextAnswer(message, facts);
        images += checked.length;
        flagged += checked.filter((c) => c.flags.length > 0).length;
        written += await writeAltTextDrafts(this.db, target.productId, facts, checked, { model: message.model ?? model, provider: 'claude' });
      } catch (err) {
        failures.push({ key: entry.custom_id, reason: err instanceof Error ? err.message.slice(0, 200) : String(err) });
      }
    }

    const result = { batchId: meta.batchId, images, draftsWritten: written, flagged, failures, costUsd: round(costUsd, 4) };
    await this.rows(sql`
      UPDATE ai_jobs SET status = 'collected', result = ${JSON.stringify(result)}::jsonb,
        processed_items = ${images}, failed_items = ${failures.length}, progress = 100,
        completed_at = now(), updated_at = now(),
        metadata = metadata || jsonb_build_object('reservedUsd', 0)
      WHERE id = ${jobId}::uuid`);
    return { jobId, status: 'collected', result };
  }

  private async logFailure(provider: AiProvider, correlationId: string, started: number, productId: string, images: number, userId: string | undefined, err: unknown) {
    await this.repo
      .logCall({
        correlationId, provider, module: 'image', promptSlug: 'image.alt_text', feature: 'alt_text', model: this.modelFor(provider), status: 'error',
        latencyMs: Date.now() - started, inputTokens: 0, outputTokens: 0, costUsd: 0, userId,
        error: err instanceof Error ? err.message : String(err),
        metadata: { productId, images, promptVersion: ALT_TEXT_PROMPT_VERSION },
      })
      .catch(() => undefined);
  }

  async listBatches(limit = 20) {
    return this.rows(sql`
      SELECT id, status, total_items, processed_items, failed_items, result, metadata, created_at, completed_at
      FROM ai_jobs WHERE job_type = ${CLAUDE_ALT_BATCH_JOB_TYPE} ORDER BY created_at DESC LIMIT ${limit}`);
  }

  /** Batches still waiting on Anthropic, for the scheduled collector. */
  async submittedBatchIds(): Promise<string[]> {
    return (await this.rows(sql`SELECT id FROM ai_jobs WHERE job_type = ${CLAUDE_ALT_BATCH_JOB_TYPE} AND status = 'submitted' AND COALESCE(metadata->>'provider', 'claude') = 'claude' ORDER BY created_at LIMIT 20`)).map((r) => String(r.id));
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
