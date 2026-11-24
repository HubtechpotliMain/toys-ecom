import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional, forwardRef } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { CatalogCacheService } from '../../catalog/catalog-cache.service';
import { ALT_DRAFT_ENTITY, ALT_DRAFT_TYPE, ClaudeAltTextService } from './claude-alt-text.service';
import { isCleanAlt, parseAltDraft, type AltDraftPayload } from './alt-text.task';

const DRAFT_ENTITY = ALT_DRAFT_ENTITY;
const DRAFT_TYPE = ALT_DRAFT_TYPE;
type Row = Record<string, unknown>;

/**
 * The human half of image alt text: the review queue and the only code that
 * writes alt text to an image. Generation (claude-alt-text.service.ts) only
 * ever creates drafts.
 */
@Injectable()
export class ClaudeAltTextReviewService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly generator: ClaudeAltTextService,
    @Optional() @Inject(forwardRef(() => CatalogCacheService)) private readonly catalogCache?: CatalogCacheService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  private async rows(query: ReturnType<typeof sql>): Promise<Row[]> {
    const res = (await this.db.execute(query)) as unknown as Row[];
    return Array.isArray(res) ? res : [];
  }

  /** Drafts waiting for a decision, each with the photo and its product. */
  async review(opts: { limit?: number; offset?: number; onlyFlagged?: boolean }) {
    const limit = clamp(opts.limit, 40, 100);
    const offset = Math.max(Number(opts.offset) || 0, 0);
    const rows = await this.rows(sql`
      SELECT d.id, d.entity_id AS asset_id, d.content, d.model, d.created_at, ma.public_url, ma.alt_text
      FROM ai_generated_content d
      JOIN media_assets ma ON ma.id = d.entity_id
      WHERE d.entity_type = ${DRAFT_ENTITY} AND d.content_type = ${DRAFT_TYPE} AND d.status = 'draft'
      ORDER BY d.created_at, d.id
      LIMIT ${opts.onlyFlagged ? 500 : limit} OFFSET ${opts.onlyFlagged ? 0 : offset}`);
    const productIds = new Set<string>();
    let items = rows
      .map((r) => {
        const payload = parseAltDraft(String(r.content ?? ''));
        if (!payload) return null;
        productIds.add(payload.productId);
        return { draftId: String(r.id), assetId: String(r.asset_id), imageUrl: String(r.public_url ?? ''), currentAlt: (r.alt_text as string | null) ?? null, model: String(r.model ?? ''), createdAt: r.created_at, clean: isCleanAlt(payload), ...payload };
      })
      .filter((i): i is NonNullable<typeof i> => i !== null);
    if (opts.onlyFlagged) items = items.filter((i) => !i.clean).slice(offset, offset + limit);

    const names = new Map<string, string>();
    if (productIds.size) {
      const list = sql.join([...productIds].map((id) => sql`${id}::uuid`), sql`, `);
      for (const r of await this.rows(sql`SELECT id, name FROM products WHERE id IN (${list})`)) names.set(String(r.id), String(r.name ?? ''));
    }
    const backlog = await this.generator.backlog();
    return { backlog, items: items.map((i) => ({ ...i, productName: names.get(i.productId) ?? '' })) };
  }

  /**
   * Approve one draft. By default it only fills an EMPTY alt text; an alt text
   * someone wrote by hand is never replaced unless `overwrite` is passed, and
   * then the old value is kept on the draft so it can be restored.
   */
  async approve(draftId: string, opts: { content?: string; overwrite?: boolean; userId?: string }) {
    const [draft] = await this.rows(sql`
      SELECT d.id, d.entity_id AS asset_id, d.content, d.status, ma.alt_text
      FROM ai_generated_content d JOIN media_assets ma ON ma.id = d.entity_id
      WHERE d.id = ${draftId}::uuid AND d.entity_type = ${DRAFT_ENTITY} AND d.content_type = ${DRAFT_TYPE} LIMIT 1`);
    if (!draft) throw new NotFoundException('Alt-text draft not found');
    if (draft.status !== 'draft') throw new ConflictException(`Draft is already ${String(draft.status)}`);
    const payload = parseAltDraft(String(draft.content ?? ''));
    if (!payload) throw new ConflictException('Draft content is unreadable');

    const alt = (opts.content ?? payload.alt).replace(/\s+/g, ' ').trim();
    if (alt.length < 5 || alt.length > 255) throw new BadRequestException('Alt text must be 5 to 255 characters');
    const previous = ((draft.alt_text as string | null) ?? '').trim();
    if (previous && !opts.overwrite) {
      throw new ConflictException('This image already has alt text. Pass overwrite to replace it.');
    }

    const stored: AltDraftPayload = { ...payload, alt, previous: previous || null };
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`UPDATE media_assets SET alt_text = ${alt}, updated_at = now() WHERE id = ${String(draft.asset_id)}::uuid`);
      await tx.execute(sql`
        UPDATE ai_generated_content SET status = 'approved', content = ${JSON.stringify(stored)},
          approved_by = ${opts.userId ?? null}, approved_at = now(), updated_at = now()
        WHERE id = ${draftId}::uuid AND status = 'draft'`);
    });
    await this.catalogCache?.onProductWrite('ai_alt_text', payload.productId).catch(() => undefined);
    return { draftId, assetId: String(draft.asset_id), alt, replaced: previous || null };
  }

  /** Approve many at once. Only clean, confident drafts are accepted; the rest are returned as skipped. */
  async approveClean(draftIds: string[], userId?: string) {
    const approved: string[] = [];
    const skipped: Array<{ draftId: string; reason: string }> = [];
    for (const draftId of [...new Set(draftIds)].slice(0, 200)) {
      const [row] = await this.rows(sql`SELECT content FROM ai_generated_content WHERE id = ${draftId}::uuid AND entity_type = ${DRAFT_ENTITY} AND status = 'draft'`);
      const payload = row ? parseAltDraft(String(row.content ?? '')) : null;
      if (!payload) {
        skipped.push({ draftId, reason: 'not a waiting draft' });
        continue;
      }
      if (!isCleanAlt(payload)) {
        skipped.push({ draftId, reason: 'flagged: needs a person to look at the photo' });
        continue;
      }
      try {
        await this.approve(draftId, { userId });
        approved.push(draftId);
      } catch (err) {
        skipped.push({ draftId, reason: err instanceof Error ? err.message : String(err) });
      }
    }
    return { approved: approved.length, skipped };
  }

  async reject(draftId: string) {
    const rows = await this.rows(sql`
      UPDATE ai_generated_content SET status = 'rejected', updated_at = now()
      WHERE id = ${draftId}::uuid AND entity_type = ${DRAFT_ENTITY} AND content_type = ${DRAFT_TYPE} AND status = 'draft' RETURNING id`);
    if (!rows.length) throw new NotFoundException('Alt-text draft not found or already decided');
    return { draftId, status: 'rejected' };
  }

  /** Undo an approval: put back whatever alt text the image had before (usually none). */
  async rollback(draftId: string) {
    const [draft] = await this.rows(sql`
      SELECT d.entity_id AS asset_id, d.content, d.status, ma.alt_text
      FROM ai_generated_content d JOIN media_assets ma ON ma.id = d.entity_id
      WHERE d.id = ${draftId}::uuid AND d.entity_type = ${DRAFT_ENTITY} AND d.content_type = ${DRAFT_TYPE} LIMIT 1`);
    if (!draft) throw new NotFoundException('Alt-text draft not found');
    if (draft.status !== 'approved') throw new ConflictException('Only an approved draft can be rolled back');
    const payload = parseAltDraft(String(draft.content ?? ''));
    if (!payload) throw new ConflictException('Draft content is unreadable');
    // If someone edited the alt text since, their edit wins.
    if (((draft.alt_text as string | null) ?? '').trim() !== payload.alt) {
      throw new ConflictException('The alt text was changed after this approval; it was left as it is.');
    }
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`UPDATE media_assets SET alt_text = ${payload.previous ?? null}, updated_at = now() WHERE id = ${String(draft.asset_id)}::uuid`);
      await tx.execute(sql`UPDATE ai_generated_content SET status = 'rolled_back', updated_at = now() WHERE id = ${draftId}::uuid`);
    });
    await this.catalogCache?.onProductWrite('ai_alt_text_rollback', payload.productId).catch(() => undefined);
    return { draftId, restored: payload.previous ?? null };
  }
}

function clamp(value: unknown, fallback: number, max: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), max) : fallback;
}
