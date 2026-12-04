import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { AppConfigService } from '../../../config/config.service';
import { ProductViewAssembler } from '../../pim/product-view.assembler';
import { ClaudeClientService } from './claude-client.service';
import { ClaudeRepository } from './claude.repository';
import { claudeCostUsd, claudePriceFor, usageFromSdk, BATCH_MULTIPLIER } from './claude-pricing';
import {
  CONTENT_PACK_PROMPT_VERSION,
  CONTENT_PACK_SYSTEM,
  ContentPackSchema,
  buildContentPackFacts,
  contentPackPhotoUrls,
  contentPackUserContent,
  CONTENT_PACK_MAX_PHOTOS,
  type ContentPack,
  type ContentPackFacts,
} from './content-pack.task';
import { contentPackToDrafts, parseContentPack } from './content-pack.drafts';
import { validateCopy, type ClaimIssue } from './claims.validator';
import { StructuredAiService } from '../structured/structured-ai.service';
import { asMessageLike, fromClaudeParams, type StructuredResult } from '../structured/structured-ai.types';
import { PROVIDER_LABEL, type AiProvider } from '../provider-selection/provider-selection.types';
import { openAiPriceFor } from '../cost/openai-pricing';

/** Adaptive thinking is on for these models; tokens it uses count toward max_tokens. */
const MAX_TOKENS = 16_000;
/** Planning figures per product for the spend reservation (measured by the eval; update then). */
/** Text facts and prompt, plus up to four photos at roughly 1,600 tokens each. */
const EST_INPUT_TOKENS = 2_500 + CONTENT_PACK_MAX_PHOTOS * 1_600;
const EST_OUTPUT_TOKENS = 6_000;
const MAX_BATCH_PRODUCTS = 1_000;
const FACTS_CONCURRENCY = 6;

export interface ContentPackRunResult {
  productId: string;
  model: string;
  provider: AiProvider;
  /** Set when the selected provider failed and the other one wrote this. */
  fellBackFrom?: AiProvider;
  pack: ContentPack;
  issues: Record<string, ClaimIssue[]>;
  costUsd: number;
  usage: StructuredResult['usage'];
  draftsWritten: number;
}

@Injectable()
export class ClaudeContentService {
  private readonly logger = new Logger(ClaudeContentService.name);

  constructor(
    private readonly claude: ClaudeClientService,
    private readonly repo: ClaudeRepository,
    private readonly assembler: ProductViewAssembler,
    private readonly config: AppConfigService,
    private readonly structuredAi: StructuredAiService,
  ) {}

  /**
   * Spend so far, reservations for running batches, and what is left under
   * this provider's cap (AI_CLAUDE_BUDGET_USD, or AI_OPENAI_BUDGET_USD which
   * is off by default: capUsd and remainingUsd are then null).
   */
  async budget(provider: AiProvider = 'claude') {
    const [spent, reserved] = await Promise.all([this.repo.recordedSpendUsd(provider), this.repo.reservedSpendUsd(provider)]);
    const capUsd: number | null = provider === 'claude' ? this.config.ai.claudeBudgetUsd : this.config.ai.openaiBudgetUsd;
    return {
      provider,
      capUsd,
      spentUsd: round(spent),
      reservedUsd: round(reserved),
      remainingUsd: capUsd === null ? null : round(capUsd - spent - reserved),
      enabled: provider === 'claude' ? this.claude.enabled : this.config.ai.enabled && Boolean(this.config.ai.openaiApiKey),
      models: provider === 'claude' ? this.claude.models : { content: this.openAiModel(), vision: this.config.ai.openaiTasks.tasks.alt_text.model, judge: this.openAiModel() },
    };
  }

  openAiModel(): string {
    return this.config.ai.openaiTasks.tasks.content.model;
  }

  /** The model a provider uses for content packs. */
  modelFor(provider: AiProvider): string {
    return provider === 'openai' ? this.openAiModel() : this.claude.models.content;
  }

  estimatePerProductUsd(model: string, opts: { batch: boolean }): number {
    if (!/^claude/i.test(model)) {
      // OpenAI: same token planning figures at the OpenAI rate; unpriced counts as 0 (with a warning).
      const p = openAiPriceFor(model);
      const usd = p ? (EST_INPUT_TOKENS * p.input + EST_OUTPUT_TOKENS * p.output) / 1_000_000 : 0;
      return opts.batch ? usd * BATCH_MULTIPLIER : usd;
    }
    claudePriceFor(model); // throws on an unpriced model
    return claudeCostUsd(
      model,
      { inputTokens: EST_INPUT_TOKENS, outputTokens: EST_OUTPUT_TOKENS, cacheReadTokens: 0, cacheWriteTokens: 0 },
      { batch: opts.batch },
    );
  }

  /** Refuses (HTTP 402) when this estimate would take this provider's spend past its cap. */
  async assertWithinBudget(estimateUsd: number, provider: AiProvider = 'claude') {
    const b = await this.budget(provider);
    if (b.remainingUsd !== null && estimateUsd > b.remainingUsd) {
      const envVar = provider === 'claude' ? 'AI_CLAUDE_BUDGET_USD' : 'AI_OPENAI_BUDGET_USD';
      throw new HttpException(
        `${PROVIDER_LABEL[provider]} spend cap reached: ${b.spentUsd} spent and ${b.reservedUsd} reserved of ${b.capUsd}; this request needs about ${round(estimateUsd)}. Raise ${envVar} to continue.`,
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
  }

  private async factsFor(productId: string, staffNotes?: string | null): Promise<ContentPackFacts> {
    const view = await this.assembler.assemble(productId, { includeCost: false });
    const phrases = await this.repo.targetPhrases(productId, view.general.category?.id);
    const facts = buildContentPackFacts(view, phrases, staffNotes);
    this.photos.set(facts, contentPackPhotoUrls(view));
    return facts;
  }

  /** Photo URLs for a facts object, kept beside it so they are never serialised into the prompt text. */
  private readonly photos = new WeakMap<object, string[]>();

  private requestParams(model: string, facts: ContentPackFacts): Anthropic.MessageCreateParamsNonStreaming {
    return {
      model,
      max_tokens: MAX_TOKENS,
      // No temperature/top_p: current Claude models reject sampling parameters.
      system: [{ type: 'text', text: CONTENT_PACK_SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: contentPackUserContent(facts, this.photos.get(facts) ?? []) }],
      output_config: {
        effort: 'high',
        format: { type: 'json_schema', schema: contentPackJsonSchema() },
      },
    };
  }

  /**
   * One product, synchronously. Used by the eval and the "try one product"
   * admin action. With `writeDrafts` the fields go to the review queue as drafts;
   * nothing is ever written to the live product here.
   */
  async generateOne(
    productId: string,
    opts: {
      model?: string;
      writeDrafts: boolean;
      userId?: string;
      trigger?: 'manual' | 'auto' | 'batch';
      staffNotes?: string | null;
      /** Force a provider (a queued OpenAI batch); otherwise the AI Settings selection decides. */
      provider?: AiProvider;
      batchJobId?: string;
    },
  ): Promise<ContentPackRunResult> {
    const facts = await this.factsFor(productId, opts.staffNotes);
    const outcome = await this.structuredAi.run(
      'content_pack',
      async (provider, client) => {
        // An explicit model only applies to the provider it belongs to.
        const explicit = opts.model && /^claude/i.test(opts.model) === (provider === 'claude') ? opts.model : undefined;
        const model = explicit ?? this.modelFor(provider);
        await this.assertWithinBudget(this.estimatePerProductUsd(model, { batch: false }), provider);
        const correlationId = randomUUID();
        const started = Date.now();
        const params = this.requestParams(provider === 'claude' ? model : this.claude.models.content, facts);
        let res: StructuredResult;
        try {
          res = await client.generate({ ...fromClaudeParams(params), task: 'content_pack', schemaName: 'content_pack', openaiModel: provider === 'openai' ? model : undefined });
        } catch (err) {
          await this.repo.logCall({
            correlationId,
            provider,
            feature: opts.batchJobId ? 'content_pack_batch' : 'content_pack',
            model,
            status: 'error',
            latencyMs: Date.now() - started,
            inputTokens: 0,
            outputTokens: 0,
            costUsd: 0,
            userId: opts.userId,
            error: err instanceof Error ? err.message : String(err),
            metadata: { productId, promptVersion: CONTENT_PACK_PROMPT_VERSION, ...(opts.batchJobId ? { jobId: opts.batchJobId } : {}) },
          });
          throw err;
        }
        await this.repo.logCall({
          correlationId,
          provider,
          feature: opts.batchJobId ? 'content_pack_batch' : 'content_pack',
          model: res.model,
          status: res.stop === 'refusal' ? 'refused' : 'success',
          latencyMs: res.latencyMs,
          inputTokens: res.usage.inputTokens,
          outputTokens: res.usage.outputTokens,
          costUsd: res.costUsd,
          userId: opts.userId,
          metadata: {
            productId,
            promptVersion: CONTENT_PACK_PROMPT_VERSION,
            stopReason: res.rawStopReason,
            cacheReadTokens: res.usage.cachedInputTokens,
            cacheWriteTokens: res.usage.cacheWriteTokens,
            batch: false,
            trigger: opts.trigger ?? 'manual',
            ...(opts.batchJobId ? { jobId: opts.batchJobId } : {}),
            ...(res.structuredFallback ? { structuredFallback: true } : {}),
          },
        });
        return { res, model };
      },
      { provider: opts.provider },
    );

    const { res, model } = outcome.value;
    const pack = parseContentPack(asMessageLike(res));
    const issues = validatePack(pack, facts);
    let draftsWritten = 0;
    if (opts.writeDrafts) {
      const drafts = contentPackToDrafts(productId, pack, { model, promptVersion: CONTENT_PACK_PROMPT_VERSION });
      draftsWritten = (await this.repo.insertDrafts(drafts, outcome.provider)).length;
    }
    return {
      productId,
      model,
      provider: outcome.provider,
      ...(outcome.fellBackFrom ? { fellBackFrom: outcome.fellBackFrom } : {}),
      pack,
      issues,
      costUsd: round(res.costUsd, 6),
      usage: res.usage,
      draftsWritten,
    };
  }

  /** What a batch over these products would cost, without sending anything. */
  async planBatch(productIds: string[], model?: string, provider: AiProvider = 'claude') {
    const ids = uniqueIds(productIds);
    model ??= this.modelFor(provider);
    // OpenAI "batches" run as queued synchronous calls at the standard rate.
    const perProduct = this.estimatePerProductUsd(model, { batch: provider === 'claude' });
    const b = await this.budget(provider);
    return {
      provider,
      model,
      products: ids.length,
      estimatedUsd: round(perProduct * ids.length),
      perProductUsd: round(perProduct, 4),
      budget: b,
      fitsBudget: b.remainingUsd === null || perProduct * ids.length <= b.remainingUsd,
      note: provider === 'openai'
        ? `Estimate assumes ~${EST_INPUT_TOKENS} input and ~${EST_OUTPUT_TOKENS} output tokens per product at the OpenAI standard rate (the run is queued product by product, not sent to the Batch API). Actual cost is recorded per call.`
        : `Estimate assumes ~${EST_INPUT_TOKENS} input and ~${EST_OUTPUT_TOKENS} output tokens per product at the Batch API rate (${BATCH_MULTIPLIER * 100}% of list price). Actual cost is recorded from usage when results are collected.`,
    };
  }

  /** Submit a Message Batch. Results become drafts only when collected. */
  async submitBatch(productIds: string[], opts: { model?: string; userId?: string }) {
    const model = opts.model ?? this.claude.models.content;
    const ids = uniqueIds(productIds);
    if (!ids.length) throw new BadRequestException('No products given');
    if (ids.length > MAX_BATCH_PRODUCTS) {
      throw new BadRequestException(`At most ${MAX_BATCH_PRODUCTS} products per batch`);
    }
    const reservedUsd = this.estimatePerProductUsd(model, { batch: true }) * ids.length;
    await this.assertWithinBudget(reservedUsd);

    // Reading ~750 products one at a time took minutes; a small pool keeps the
    // request inside the HTTP timeout without flooding the database pool.
    const requests: BatchRequest[] = [];
    const skipped: Array<{ productId: string; reason: string }> = [];
    let next = 0;
    const worker = async () => {
      while (next < ids.length) {
        const productId = ids[next++]!;
        try {
          const facts = await this.factsFor(productId);
          requests.push({ custom_id: productId, params: this.requestParams(model, facts) });
        } catch (err) {
          skipped.push({ productId, reason: err instanceof NotFoundException ? 'not found' : String(err) });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(FACTS_CONCURRENCY, ids.length) }, worker));
    if (!requests.length) throw new BadRequestException('None of the products could be read');

    const batch = await this.claude.sdk().messages.batches.create({ requests });
    const job = await this.repo.createBatchJob({
      batchId: batch.id,
      productIds: requests.map((r) => r.custom_id),
      model,
      reservedUsd,
      createdBy: opts.userId,
    });
    this.logger.log(`Claude batch ${batch.id} submitted for ${requests.length} products (job ${job.id})`);
    return { jobId: job.id, batchId: batch.id, products: requests.length, skipped, reservedUsd: round(reservedUsd) };
  }

  /**
   * Check a batch; when it has ended, write every successful result as drafts
   * (results are matched by custom_id = productId, never by position) and
   * record the actual cost.
   */
  async refreshBatch(jobId: string) {
    const job = await this.repo.findBatchJob(jobId);
    if (!job) throw new NotFoundException('Batch job not found');
    const meta = job.metadata as { batchId?: string; model?: string };
    if (!meta.batchId) throw new ConflictException('Job has no batch id');
    if (job.status !== 'submitted') return { jobId, status: job.status, result: job.result };
    // A queued OpenAI run writes drafts as it goes and closes its own row; nothing to collect from Anthropic.
    if ((job.metadata as { provider?: string }).provider === 'openai') {
      return { jobId, status: 'submitted', provider: 'openai', processing: 'in_progress', counts: { processed: job.processedItems ?? 0, total: job.totalItems ?? 0 } };
    }

    const sdk = this.claude.sdk();
    const batch = await sdk.messages.batches.retrieve(meta.batchId);
    if (batch.processing_status !== 'ended') {
      return { jobId, status: 'submitted', processing: batch.processing_status, counts: batch.request_counts };
    }

    const model = meta.model ?? this.claude.models.content;
    const expected = new Set((job.payload as { productIds?: string[] }).productIds ?? []);
    const failures: Array<{ productId: string; reason: string }> = [];
    const flagged: Record<string, number> = {};
    let written = 0;
    let costUsd = 0;
    let succeeded = 0;

    for await (const entry of await sdk.messages.batches.results(meta.batchId)) {
      const productId = entry.custom_id;
      if (!expected.has(productId)) continue;
      if (entry.result.type !== 'succeeded') {
        failures.push({ productId, reason: entry.result.type });
        continue;
      }
      const message = entry.result.message;
      const usage = usageFromSdk(message.usage);
      const cost = claudeCostUsd(model, usage, { batch: true });
      costUsd += cost;
      await this.repo.logCall({
        correlationId: `${meta.batchId}:${productId}`.slice(0, 64),
        feature: 'content_pack_batch',
        model: message.model ?? model,
        status: message.stop_reason === 'refusal' ? 'refused' : 'success',
        inputTokens: usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens,
        outputTokens: usage.outputTokens,
        costUsd: cost,
        metadata: { productId, batchId: meta.batchId, jobId, batch: true, stopReason: message.stop_reason, promptVersion: CONTENT_PACK_PROMPT_VERSION },
      });
      try {
        const pack = parseContentPack(message);
        const facts = await this.factsFor(productId);
        const issueCount = Object.values(validatePack(pack, facts)).reduce((n, list) => n + list.length, 0);
        if (issueCount) flagged[productId] = issueCount;
        const drafts = contentPackToDrafts(productId, pack, { model, promptVersion: CONTENT_PACK_PROMPT_VERSION });
        written += (await this.repo.insertDrafts(drafts)).length;
        succeeded += 1;
      } catch (err) {
        failures.push({ productId, reason: err instanceof Error ? err.message : String(err) });
      }
    }

    const result = {
      batchId: meta.batchId,
      succeeded,
      draftsWritten: written,
      failures,
      productsWithFlags: Object.keys(flagged).length,
      flagged,
      costUsd: round(costUsd, 4),
    };
    const finished = await this.repo.finishBatchJob(jobId, 'collected', result, {
      processed: succeeded,
      failed: failures.length,
    });
    if (!finished) return { jobId, status: 'collected', note: 'Already collected by another request' };
    return { jobId, status: 'collected', result };
  }

  listBatches() {
    return this.repo.listBatchJobs();
  }

  activeProductIds() {
    return this.repo.activeProductIds();
  }
}

type BatchRequest = Parameters<Anthropic['messages']['batches']['create']>[0]['requests'][number];

/**
 * JSON schema for output_config.format, from the zod schema. The SDK helper
 * also removes constraints the API does not accept (we re-validate with zod).
 */
let cachedJsonSchema: Record<string, unknown> | null = null;
function contentPackJsonSchema(): Record<string, unknown> {
  cachedJsonSchema ??= zodOutputFormat(ContentPackSchema).schema as Record<string, unknown>;
  return cachedJsonSchema;
}

export function validatePack(pack: ContentPack, facts: ContentPackFacts): Record<string, ClaimIssue[]> {
  const fields: Record<string, string> = {
    seo_title: pack.seo_title,
    meta_description: pack.meta_description,
    short_description: pack.short_description,
    description: pack.description,
    key_features: pack.key_features.map((f) => `${f.title}. ${f.description}`).join('\n'),
    faqs: pack.faqs.map((f) => `${f.question} ${f.answer}`).join('\n'),
    why_parents_love: (pack.why_parents_love ?? []).join('\n'),
    learning_benefits: (pack.learning_benefits ?? []).join('\n'),
    safety: (pack.safety ?? []).join('\n'),
    care: (pack.care ?? []).join('\n'),
    box_contents: (pack.box_contents ?? []).join('\n'),
    specifications: (pack.specifications ?? []).map((s) => `${s.name}: ${s.value}`).join('\n'),
  };
  const out: Record<string, ClaimIssue[]> = {};
  for (const [field, text] of Object.entries(fields)) {
    const issues = validateCopy(text, facts);
    if (issues.length) out[field] = issues;
  }
  return out;
}

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids.map((s) => s.trim()).filter(Boolean))];
}

function round(n: number, dp = 2): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}
