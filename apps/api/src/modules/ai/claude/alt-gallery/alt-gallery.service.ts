import { randomUUID } from 'node:crypto';
import { BadRequestException, HttpException, HttpStatus, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { AppConfigService } from '../../../../config/config.service';
import { ProductViewAssembler } from '../../../pim/product-view.assembler';
import { ImagePrepareError, PreparedImageCache, type PreparedImage } from '../../services/image-prepare';
import { ClaudeClientService } from '../claude-client.service';
import { ClaudeContentService } from '../claude-content.service';
import { ClaudeRepository } from '../claude.repository';
import { claudePriceFor } from '../claude-pricing';
import { buildContentPackFacts } from '../content-pack.task';
import { type ClaudeErrorInfo } from './claude-errors';
import { classifyAiError } from './openai-errors';
import { openAiPriceFor } from '../../cost/openai-pricing';
import { StructuredAiService } from '../../structured/structured-ai.service';
import { ProviderSelectionService } from '../../provider-selection/provider-selection.service';
import { asMessageLike, fromClaudeParams, type StructuredResult } from '../../structured/structured-ai.types';
import type { AiProvider } from '../../provider-selection/provider-selection.types';
import { altFactsFromContentPack, draftPayload } from './alt-gallery.facts';
import {
  ALT_GALLERY_BUILTIN_VERSION,
  ALT_GALLERY_PROMPT_SLUG,
  ALT_GALLERY_SYSTEM,
  IMAGES_PER_REQUEST,
  buildGalleryRequest,
  parseGalleryMessage,
  summariseRequest,
  type AltGalleryFacts,
  type ClaudeEffort,
  type GalleryImageInput,
} from './alt-gallery.prompt';
import { checkGallery, mergeRetry, type CheckedImage, type GalleryCheck } from './alt-gallery.validate';
import { weakReasons } from './alt-quality';
import { AltGalleryRepository, NEEDS_MANUAL, type AltTarget } from './alt-gallery.repository';

export type AltMode = 'only_missing_or_weak' | 'all';

/** Planning figures, replaced by measured usage once a call returns. */
export const EST_INPUT_PER_IMAGE = 1_400;
export const EST_INPUT_OVERHEAD = 1_600;
export const EST_OUTPUT_PER_IMAGE = 160;
export const EST_OUTPUT_OVERHEAD = 700;

/** Thrown to stop a whole run: credit exhausted, bad key, or a budget cap. */
export class AltRunStop extends HttpException {
  constructor(
    readonly kind: 'billing' | 'auth' | 'budget_reached' | 'spend_cap',
    message: string,
  ) {
    // 402 for money (budget, credit), 503 for a key problem; shown as-is in the admin.
    super(message, kind === 'auth' ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.PAYMENT_REQUIRED);
    this.name = 'AltRunStop';
  }
}

export interface ProductAltResult {
  productId: string;
  name: string;
  status: 'drafted' | 'skipped' | 'failed';
  skipReason?: 'no_images' | 'alt_good' | 'not_found';
  drafted: number;
  needsManual: number;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  /** The provider and model that wrote this product's drafts. */
  provider?: AiProvider;
  model?: string;
  retried: boolean;
  /** Drafts written in this call (draft or needs_manual), for callers that show them inline. */
  drafts: Array<{ targetId: string; draftId: string | null; alt: string; status: 'draft' | 'needs_manual'; reason?: string }>;
  error?: string;
  /** For the smoke test: what was sent (no base64) and what came back. */
  debug?: { requests: unknown[]; responses: unknown[]; checks: GalleryCheck[] };
}

export function estimateGalleryUsd(model: string, imageCount: number): number {
  // OpenAI ids are priced from openai-pricing.ts; an unpriced one estimates $0 (with a warning).
  const p = /^claude/i.test(model) ? claudePriceFor(model) : (openAiPriceFor(model) ?? { input: 0, output: 0 });
  const requests = Math.max(1, Math.ceil(imageCount / IMAGES_PER_REQUEST));
  const input = imageCount * EST_INPUT_PER_IMAGE + requests * EST_INPUT_OVERHEAD;
  const output = imageCount * EST_OUTPUT_PER_IMAGE + requests * EST_OUTPUT_OVERHEAD;
  return (input * p.input + output * p.output) / 1_000_000;
}

/**
 * The alt-text engine: one Claude vision call per product (up to 12 photos
 * per request), server-side validation, one corrective retry, then one draft
 * per photo. Never writes alt text to an image; approval does that
 * (AltApplyService).
 */
@Injectable()
export class AltGalleryService {
  private readonly logger = new Logger(AltGalleryService.name);
  /** Flipped off for this process if the API ever rejects output_config.format with effort. */
  private structured = true;
  private promptCache: { at: number; text: string; version: string } | null = null;

  constructor(
    private readonly repo: AltGalleryRepository,
    private readonly claude: ClaudeClientService,
    private readonly content: ClaudeContentService,
    private readonly claudeRepo: ClaudeRepository,
    private readonly assembler: ProductViewAssembler,
    private readonly config: AppConfigService,
    private readonly structuredAi: StructuredAiService,
    private readonly selection: ProviderSelectionService,
  ) {
    const ai = this.config.ai;
    this.logger.log(`Alt text: claude model=${ai.altModel} effort=${ai.altEffort} openai model=${ai.openaiTasks.tasks.alt_text.model} ALT_AI_PROVIDER=${ai.altProvider} claude=${this.claude.enabled} openai=${Boolean(ai.openaiApiKey)}`);
  }

  /** The model and reasoning effort a provider uses for alt text. */
  modelFor = (p: AiProvider): string => (p === 'openai' ? this.config.ai.openaiTasks.tasks.alt_text.model : this.model);
  effortFor = (p: AiProvider): string => (p === 'openai' ? this.config.ai.openaiTasks.tasks.alt_text.effort : this.effort);

  /** The provider alt text would use right now (selection, or its fallback) and its model. */
  async selected(): Promise<{ provider: AiProvider; model: string; problem?: string }> {
    try {
      const r = await this.selection.resolve('alt_text');
      return { provider: r.provider, model: this.modelFor(r.provider) };
    } catch (err) {
      const provider = await this.selection.selectedFor('alt_text');
      return { provider, model: this.modelFor(provider), problem: err instanceof Error ? err.message : String(err) };
    }
  }

  get model(): string {
    const m = this.config.ai.altModel;
    // Never send another provider's model id to Claude.
    return /^claude-/.test(m) ? m : 'claude-opus-5-5';
  }

  get effort(): ClaudeEffort {
    return this.config.ai.altEffort as ClaudeEffort;
  }

  /** Alt text is on (ALT_AI_PROVIDER is not "off") and at least one provider is configured. */
  get enabled(): boolean {
    return this.config.ai.altEnabled && (this.selection.configured('claude') || this.selection.configured('openai'));
  }

  assertEnabled() {
    if (!this.config.ai.altEnabled) throw new ServiceUnavailableException('Alt-text generation is switched off (ALT_AI_PROVIDER=off).');
    if (!this.enabled) {
      throw new ServiceUnavailableException('No AI provider is configured for alt text. Set OPENAI_API_KEY, or ANTHROPIC_API_KEY with AI_CLAUDE_ENABLED=true, on the API and worker services.');
    }
  }

  /** The prompt-library version when one is in production, else the built-in seed. */
  async systemPrompt(): Promise<{ text: string; version: string; source: 'library' | 'builtin' }> {
    if (this.promptCache && Date.now() - this.promptCache.at < 60_000) {
      return { text: this.promptCache.text, version: this.promptCache.version, source: this.promptCache.version.startsWith('lib') ? 'library' : 'builtin' };
    }
    let text = ALT_GALLERY_SYSTEM;
    let version = ALT_GALLERY_BUILTIN_VERSION;
    try {
      const [row] = await this.repo.rows(sql`
        SELECT v.system_prompt, v.version FROM ai_prompt_versions v
        JOIN ai_prompt_templates t ON t.id = v.template_id
        WHERE t.slug = ${ALT_GALLERY_PROMPT_SLUG} AND v.status = 'production'
        ORDER BY v.updated_at DESC NULLS LAST LIMIT 1`);
      if (row?.system_prompt && String(row.system_prompt).trim().length > 200) {
        text = String(row.system_prompt);
        version = `lib.v${String(row.version)}`;
      }
    } catch {
      // Prompt tables unavailable: the built-in text is the safe default.
    }
    this.promptCache = { at: Date.now(), text, version };
    return { text, version, source: version.startsWith('lib') ? 'library' : 'builtin' };
  }

  /** Image spend for a provider; the selected one when not given. ALT_OPENAI_BUDGET_USD is off by default (capUsd null). */
  async budget(provider?: AiProvider) {
    const sel = provider ? { provider, model: this.modelFor(provider) } : await this.selected();
    const spend = await this.repo.imageSpend(sel.provider);
    const capUsd: number | null = sel.provider === 'claude' ? this.config.ai.altBudgetUsd : this.config.ai.altOpenaiBudgetUsd;
    return { provider: sel.provider, model: sel.model, capUsd, spentUsd: round(spend.usd, 4), remainingUsd: capUsd === null ? null : round(capUsd - spend.usd, 4), ...spend };
  }

  /** Both caps for the provider: its image budget and its overall cap. */
  async assertBudget(estimateUsd: number, provider: AiProvider = 'claude') {
    const b = await this.budget(provider);
    if (b.capUsd !== null && b.spentUsd + estimateUsd > b.capUsd) {
      throw new AltRunStop('budget_reached', `Alt-text budget reached: $${round(b.spentUsd)} of $${b.capUsd} spent; the next product needs about $${round(estimateUsd, 3)}.`);
    }
    try {
      await this.content.assertWithinBudget(estimateUsd, provider);
    } catch (err) {
      if (err instanceof HttpException && err.getStatus() === HttpStatus.PAYMENT_REQUIRED) throw new AltRunStop('spend_cap', err.message);
      throw err;
    }
  }

  async facts(productId: string): Promise<AltGalleryFacts> {
    const view = await this.assembler.assemble(productId, { includeCost: false });
    return altFactsFromContentPack(buildContentPackFacts(view));
  }

  /** Images this mode would send, with the reason each one qualifies. */
  selectTargets(gallery: { name: string; images: AltTarget[] }, mode: AltMode) {
    const alts = gallery.images.map((i) => i.currentAlt);
    return gallery.images
      .map((img) => ({ img, reasons: weakReasons(img.currentAlt, gallery.name, alts) }))
      .filter((x) => mode === 'all' || x.reasons.length > 0);
  }

  async generateForProduct(
    productId: string,
    opts: { mode: AltMode; userId?: string; jobId?: string; runId?: string; cache?: PreparedImageCache; debug?: boolean; onlyTargetIds?: string[] },
  ): Promise<ProductAltResult> {
    const gallery = (await this.repo.galleries([productId])).get(productId);
    const result: ProductAltResult = {
      productId,
      name: gallery?.name ?? '',
      status: 'skipped',
      drafted: 0,
      needsManual: 0,
      costUsd: 0,
      inputTokens: 0,
      outputTokens: 0,
      retried: false,
      drafts: [],
      ...(opts.debug ? { debug: { requests: [], responses: [], checks: [] } } : {}),
    };
    if (!gallery) return { ...result, skipReason: 'not_found' };
    if (!gallery.images.length) return { ...result, skipReason: 'no_images' };
    const selected = this.selectTargets(gallery, opts.onlyTargetIds?.length ? 'all' : opts.mode)
      .map((x) => x.img)
      .filter((img) => !opts.onlyTargetIds?.length || opts.onlyTargetIds.includes(img.id));
    if (!selected.length) return { ...result, skipReason: 'alt_good' };

    this.assertEnabled();
    const cache = opts.cache ?? new PreparedImageCache({ extraHosts: this.extraHosts() });
    const prompt = await this.systemPrompt();
    const facts = await this.facts(productId);
    const mainId = gallery.images[0]?.id;
    const extra = { jobId: opts.jobId ?? null, runId: opts.runId ?? null };

    // Prepare every photo first; one that cannot be read becomes a "needs manual" item.
    const ready: Array<{ target: AltTarget; image: PreparedImage }> = [];
    for (const target of selected) {
      try {
        ready.push({ target, image: await cache.get({ url: target.url, variants: target.variants }) });
      } catch (err) {
        const code = err instanceof ImagePrepareError ? err.code : 'download_failed';
        result.drafts.push({ targetId: target.id, draftId: await this.saveManual(productId, target, null, `image_${code}`, extra), alt: '', status: NEEDS_MANUAL, reason: `image_${code}` });
        result.needsManual += 1;
      }
    }

    // Photos not being redone still count for uniqueness.
    const keptAlts = gallery.images.filter((i) => !selected.includes(i) && i.currentAlt?.trim()).map((i) => i.currentAlt as string);
    const written: string[] = [...keptAlts];

    for (let start = 0; start < ready.length; start += IMAGES_PER_REQUEST) {
      const chunk = ready.slice(start, start + IMAGES_PER_REQUEST);
      const inputs: GalleryImageInput[] = chunk.map((c) => ({ imageId: `img-${c.target.position}`, position: c.target.position, currentAlt: c.target.currentAlt, image: c.image }));
      const ids = inputs.map((i) => i.imageId);
      const base = { facts, images: inputs, earlierAlts: written.length ? [...written] : undefined, totalImages: gallery.images.length };
      const ctx = { productName: gallery.name, imageIds: ids, mainImageId: mainId ? `img-1` : undefined, earlierAlts: written };

      let first: GalleryCheck | null = null;
      let retry: GalleryCheck | null = null;
      try {
        first = await this.call(productId, prompt, { ...base }, ctx, chunk.length, opts.userId, result);
        if (!first.ok) {
          result.retried = true;
          retry = await this.call(productId, prompt, { ...base, fixInstructions: first.fixInstructions.slice(0, 30) }, ctx, chunk.length, opts.userId, result).catch((err) => {
            if (err instanceof AltRunStop || classifyAiError(result.provider ?? 'claude', err).permanent) throw err;
            return null;
          });
        }
      } catch (err) {
        if (err instanceof AltRunStop) throw err;
        const info = classifyAiError(result.provider ?? 'claude', err);
        if (info.permanent && info.kind !== 'spend_cap') throw new AltRunStop(info.kind === 'auth' ? 'auth' : 'billing', info.message);
        result.status = 'failed';
        result.error = info.message;
        continue; // other chunks may still work; these photos stay as they are and are picked up next run
      }

      const merged = mergeRetry(first, retry, ids);
      for (const img of merged.accepted) {
        const target = chunk.find((c) => `img-${c.target.position}` === img.imageId)!.target;
        const draftId = await this.repo.replaceDraft({
          kind: target.kind,
          targetId: target.id,
          status: 'draft',
          payload: draftPayload(productId, target, img, extra),
          model: result.model ?? this.model,
          provider: result.provider ?? 'claude',
          promptVersion: prompt.version,
          tokenCount: 0,
        });
        if (img.alt) written.push(img.alt);
        result.drafts.push({ targetId: target.id, draftId, alt: img.alt, status: 'draft' });
        result.drafted += 1;
      }
      for (const m of merged.manual) {
        const target = chunk.find((c) => `img-${c.target.position}` === m.imageId)!.target;
        result.drafts.push({ targetId: target.id, draftId: await this.saveManual(productId, target, m.lastAttempt, m.reason, extra, result), alt: m.lastAttempt?.alt ?? '', status: NEEDS_MANUAL, reason: m.reason });
        result.needsManual += 1;
      }
    }
    if (result.status !== 'failed') result.status = result.drafted || result.needsManual ? 'drafted' : 'skipped';
    return result;
  }

  /**
   * Media Library "AI suggest": one asset, the real image, plus where it is
   * used (product, banner, category, brand, page) as context. Saves nothing;
   * the Library's own "apply" step is the approval (AltApplyService).
   */
  async suggestForAsset(assetId: string, userId?: string) {
    this.assertEnabled();
    const [asset] = await this.repo.rows(sql`
      SELECT id, public_url, alt_text, mime_type FROM media_assets WHERE id = ${assetId}::uuid AND deleted_at IS NULL LIMIT 1`);
    if (!asset) throw new NotFoundException('Asset not found');
    if (!String(asset.mime_type ?? '').startsWith('image/')) throw new BadRequestException('AI suggestions are only available for images');
    const variants: Record<string, string> = {};
    for (const v of await this.repo.rows(sql`SELECT variant_type, public_url FROM media_variants WHERE asset_id = ${assetId}::uuid`)) {
      if (v.public_url) variants[String(v.variant_type)] = String(v.public_url);
    }
    const [pm] = await this.repo.rows(sql`SELECT product_id FROM product_media WHERE asset_id = ${assetId}::uuid LIMIT 1`);
    const facts: AltGalleryFacts = pm
      ? await this.facts(String(pm.product_id))
      : { name: '', brand: null, category_path: [], age_range: null, gender: null, variants: [], key_attributes: [] };
    const usage = await this.repo.assetUsage(assetId);
    if (usage.length) facts.usage = usage;

    let image: PreparedImage;
    try {
      image = await new PreparedImageCache({ extraHosts: this.extraHosts() }).get({ url: String(asset.public_url), variants });
    } catch (err) {
      throw new BadRequestException(err instanceof ImagePrepareError ? `Image could not be prepared (${err.code}): ${err.message}` : 'Image could not be downloaded');
    }
    const prompt = await this.systemPrompt();
    const scratch: ProductAltResult = { productId: assetId, name: facts.name, status: 'skipped', drafted: 0, needsManual: 0, costUsd: 0, inputTokens: 0, outputTokens: 0, retried: false, drafts: [] };
    const input = { facts, images: [{ imageId: 'img-1', position: 1, currentAlt: (asset.alt_text as string | null) ?? null, image }], totalImages: 1 };
    const ctx = { productName: facts.name, imageIds: ['img-1'] };
    let check = await this.call(assetId, prompt, input, ctx, 1, userId, scratch);
    if (!check.ok) check = await this.call(assetId, prompt, { ...input, fixInstructions: check.fixInstructions }, ctx, 1, userId, scratch);
    const img = check.images[0];
    return {
      provider: scratch.provider ?? 'claude',
      model: scratch.model ?? this.model,
      altText: img?.alt ?? '',
      decorative: img?.decorative ?? false,
      view: img?.view ?? 'other',
      confidence: img?.confidence ?? 'low',
      issues: img?.issues ?? [],
      note: img?.note ?? '',
      problems: img?.errors ?? ['missing'],
      usage,
      costUsd: scratch.costUsd,
    };
  }

  private async saveManual(productId: string, target: AltTarget, last: CheckedImage | null, reason: string, extra: { jobId: string | null; runId: string | null }, by?: Pick<ProductAltResult, 'provider' | 'model'>): Promise<string | null> {
    return this.repo.replaceDraft({
      kind: target.kind,
      targetId: target.id,
      status: NEEDS_MANUAL,
      payload: draftPayload(productId, target, last, { ...extra, needsManualReason: reason }),
      model: by?.model ?? this.model,
      provider: by?.provider ?? 'claude',
      promptVersion: (await this.systemPrompt()).version,
      tokenCount: 0,
    });
  }

  private extraHosts(): string[] {
    const h = (u?: string | null) => {
      try {
        return u ? [new URL(u).hostname] : [];
      } catch {
        return [];
      }
    };
    return h(this.config.r2?.publicUrl);
  }

  /**
   * One request (budget-checked, logged), parsed and validated, on the
   * provider AI Settings selects for alt text. A permanent billing/auth error
   * falls back to the other provider when fallback is on; otherwise it stops
   * the run (AltRunStop) with a message saying what to do.
   */
  private async call(
    productId: string,
    prompt: { text: string; version: string },
    input: Parameters<typeof buildGalleryRequest>[0]['input'],
    ctx: Parameters<typeof checkGallery>[1],
    imageCount: number,
    userId: string | undefined,
    result: ProductAltResult,
  ): Promise<GalleryCheck> {
    let lastInfo: ClaudeErrorInfo | null = null;
    let outcome;
    try {
      outcome = await this.structuredAi.run(
        'alt_text',
        async (provider, client) => {
          const model = this.modelFor(provider);
          await this.assertBudget(estimateGalleryUsd(model, imageCount), provider);
          // OpenAI always gets the strict schema; the Claude flag below is Claude-only.
          const structured = provider === 'openai' || this.structured;
          let request = buildGalleryRequest({ model: this.model, effort: this.effort, system: prompt.text, input, structured });
          const neutral = () => ({ ...fromClaudeParams(request), task: 'alt_text' as const, schemaName: 'alt_gallery', openaiModel: provider === 'openai' ? model : undefined });
          const correlationId = randomUUID();
          const started = Date.now();
          let res: StructuredResult;
          try {
            res = await client.generate(neutral());
          } catch (err) {
            const info = classifyAiError(provider, err);
            // Structured output not accepted together with effort: drop format, rely on the prompt + JSON parse.
            if (provider === 'claude' && info.kind === 'invalid_request' && this.structured && /format|json_schema|output_config/i.test(info.message)) {
              this.logger.warn(`output_config.format rejected (${info.message}); continuing without structured output`);
              this.structured = false;
              request = buildGalleryRequest({ model: this.model, effort: this.effort, system: prompt.text, input, structured: false });
              res = await client.generate(neutral());
            } else {
              await this.log(correlationId, productId, userId, started, null, info, imageCount, prompt.version, provider, model);
              throw err;
            }
          }
          await this.log(correlationId, productId, userId, started, res, null, imageCount, prompt.version, provider, model);
          return { res, request };
        },
        { onFailedAttempt: (_p, _e, info) => void (lastInfo = info) },
      );
    } catch (err) {
      if (err instanceof AltRunStop) throw err;
      const body = err instanceof HttpException ? (err.getResponse() as { code?: string; message?: string }) : null;
      if (body?.code === 'AI_PROVIDER_BILLING' || body?.code === 'AI_PROVIDER_AUTH' || body?.code === 'AI_PROVIDER_NOT_CONFIGURED') {
        throw new AltRunStop(body.code === 'AI_PROVIDER_BILLING' ? 'billing' : 'auth', String(body.message ?? 'AI provider unavailable'));
      }
      const info = lastInfo as ClaudeErrorInfo | null;
      if (info?.permanent && info.kind !== 'spend_cap') throw new AltRunStop(info.kind === 'auth' ? 'auth' : 'billing', info.message);
      throw err;
    }
    const { res, request } = outcome.value;
    result.provider = outcome.provider;
    result.model = res.model;
    result.costUsd = round(result.costUsd + res.costUsd, 6);
    result.inputTokens += res.usage.inputTokens;
    result.outputTokens += res.usage.outputTokens;

    if (result.debug) {
      result.debug.requests.push({ provider: outcome.provider, ...(summariseRequest(request) as object) });
      result.debug.responses.push({ provider: outcome.provider, stop_reason: res.rawStopReason, usage: res.usage, text: res.text });
    }
    const parsed = parseGalleryMessage(asMessageLike(res));
    const check = checkGallery(parsed, ctx);
    result.debug?.checks.push(check);
    return check;
  }

  private async log(
    correlationId: string,
    productId: string,
    userId: string | undefined,
    started: number,
    ok: StructuredResult | null,
    err: ClaudeErrorInfo | null,
    images: number,
    promptVersion: string,
    provider: AiProvider,
    model: string,
  ) {
    await this.claudeRepo
      .logCall({
        correlationId,
        provider,
        module: 'image',
        promptSlug: ALT_GALLERY_PROMPT_SLUG,
        feature: 'alt_gallery',
        model: ok?.model ?? model,
        status: ok ? (ok.stop === 'refusal' ? 'refused' : 'success') : 'error',
        latencyMs: Date.now() - started,
        inputTokens: ok?.usage.inputTokens ?? 0,
        outputTokens: ok?.usage.outputTokens ?? 0,
        costUsd: ok?.costUsd ?? 0,
        userId,
        error: err ? `${err.kind}: ${err.message}` : undefined,
        metadata: { productId, images, promptVersion, effort: this.effortFor(provider), ...(ok?.structuredFallback ? { structuredFallback: true } : {}) },
      })
      .catch((e) => this.logger.warn(`could not log AI call: ${String(e)}`));
  }
}

function round(n: number, dp = 2): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}
