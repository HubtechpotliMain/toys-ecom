import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { AltApplyService } from './alt-apply.service';
import { draftProvider } from '../draft-provider';
import type { AiProvider } from '../../provider-selection/provider-selection.types';
import { ALT_CONTENT_TYPE, ASSET_ENTITY, AltGalleryRepository, LEGACY_ENTITY, NEEDS_MANUAL } from './alt-gallery.repository';

type Row = Record<string, unknown>;

export interface ReviewFilters {
  page?: number;
  pageSize?: number;
  confidence?: 'high' | 'medium' | 'low';
  hasIssues?: boolean;
  needsManual?: boolean;
  search?: string;
  productId?: string;
}

export interface ReviewImage {
  draftId: string;
  status: 'draft' | 'needs_manual';
  kind: 'asset' | 'legacy';
  targetId: string;
  position: number;
  imageUrl: string;
  thumbUrl: string;
  currentAlt: string | null;
  newAlt: string;
  decorative: boolean;
  view: string;
  confidence: string;
  issues: string[];
  warnings: string[];
  note: string;
  usageCount: number;
  needsManualReason: string | null;
  /** Safe for "approve all high-confidence": confident, no issues, no warnings, not manual. */
  highConfidence: boolean;
  createdAt: string;
  /** Which provider wrote the draft (null when unknown). */
  provider: AiProvider | null;
  model: string;
}

/** Google Merchant Center rejects these most often, so the report lists them first. */
export const ISSUE_ORDER = ['watermark', 'promotional_text_overlay', 'other_brand_logo', 'wrong_product', 'low_resolution', 'blurry', 'duplicate_of_other_image', 'cropped_product', 'text_heavy', 'poor_lighting', 'busy_background'];

const parse = (s: unknown): Record<string, unknown> | null => {
  try {
    const p = JSON.parse(String(s ?? '')) as Record<string, unknown>;
    return p && typeof p === 'object' && typeof p.productId === 'string' ? p : null;
  } catch {
    return null;
  }
};
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

export function isHighConfidence(p: Record<string, unknown>, status: string): boolean {
  return status === 'draft' && p.confidence === 'high' && !arr(p.issues).length && !arr(p.warnings).length && (p.matchesProduct ?? true) !== false && arr(p.flags).length === 0;
}

@Injectable()
export class AltGalleryReviewService {
  constructor(
    private readonly repo: AltGalleryRepository,
    private readonly apply: AltApplyService,
  ) {}

  /** Undecided alt drafts whose image still exists, newest content first per image. */
  private async undecided(productId?: string): Promise<Row[]> {
    return this.repo.rows(sql`
      SELECT d.id, d.status, d.entity_type, d.entity_id, d.content, d.created_at, d.model,
        COALESCE(ma.alt_text, pi.alt) AS live_alt, COALESCE(ma.public_url, pi.url) AS url,
        CASE WHEN d.entity_type = ${ASSET_ENTITY}
          THEN (SELECT COUNT(DISTINCT pm.product_id)::int FROM product_media pm WHERE pm.asset_id = d.entity_id) ELSE 1 END AS usage_count
      FROM ai_generated_content d
      LEFT JOIN media_assets ma ON d.entity_type = ${ASSET_ENTITY} AND ma.id = d.entity_id AND ma.deleted_at IS NULL
      LEFT JOIN product_images pi ON d.entity_type = ${LEGACY_ENTITY} AND pi.id = d.entity_id
      WHERE d.content_type = ${ALT_CONTENT_TYPE} AND d.status IN ('draft', ${NEEDS_MANUAL})
        AND d.entity_type IN (${ASSET_ENTITY}, ${LEGACY_ENTITY}) AND d.content LIKE '{%'
        AND (ma.id IS NOT NULL OR pi.id IS NOT NULL)
        ${productId ? sql`AND d.content::jsonb->>'productId' = ${productId}` : sql``}
      ORDER BY d.created_at, d.id`);
  }

  private toImage(r: Row, p: Record<string, unknown>, providers: Map<string, AiProvider> = new Map()): ReviewImage {
    const target = (p.target ?? {}) as { position?: number; thumbUrl?: string | null };
    const status = String(r.status) as ReviewImage['status'];
    const url = String(r.url ?? '');
    return {
      draftId: String(r.id),
      status,
      kind: r.entity_type === LEGACY_ENTITY ? 'legacy' : 'asset',
      targetId: String(r.entity_id),
      position: Number(target.position ?? 999),
      imageUrl: url,
      thumbUrl: target.thumbUrl || url,
      currentAlt: (r.live_alt as string | null) ?? null,
      newAlt: String(p.alt ?? ''),
      decorative: p.decorative === true,
      view: String(p.view ?? p.role ?? 'other'),
      confidence: String(p.confidence ?? 'low'),
      issues: arr(p.issues).length ? arr(p.issues) : p.issue ? [String(p.issue)] : [],
      warnings: arr(p.warnings),
      note: String(p.note ?? ''),
      usageCount: Math.max(1, Number(r.usage_count ?? 1)),
      needsManualReason: (p.needsManualReason as string | undefined) ?? (status === NEEDS_MANUAL ? 'needs a person' : null),
      highConfidence: isHighConfidence(p, status),
      createdAt: r.created_at ? new Date(String(r.created_at)).toISOString() : '',
      provider: draftProvider(providers, String(r.id), r.model as string | null),
      model: String(r.model ?? ''),
    };
  }

  /** Grouped by product, 25 products per page. Nothing here writes. */
  async review(f: ReviewFilters) {
    const pageSize = Math.min(Math.max(Number(f.pageSize) || 25, 1), 50);
    const page = Math.max(1, Math.floor(Number(f.page) || 1));
    const rows = await this.undecided(f.productId);
    const providers = await this.repo.draftProviders(rows.map((r) => String(r.id)));
    const groups = new Map<string, ReviewImage[]>();
    for (const r of rows) {
      const p = parse(r.content);
      if (!p) continue;
      const img = this.toImage(r, p, providers);
      if (f.confidence && img.confidence !== f.confidence) continue;
      if (f.hasIssues && !img.issues.length) continue;
      if (f.needsManual && img.status !== NEEDS_MANUAL) continue;
      const pid = String(p.productId);
      groups.set(pid, [...(groups.get(pid) ?? []), img]);
    }
    let productIds = [...groups.keys()];
    const names = new Map<string, { name: string; slug: string }>();
    if (productIds.length) {
      for (const r of await this.repo.rows(sql`SELECT id, name, slug FROM products WHERE id IN (${sql.join(productIds.map((id) => sql`${id}::uuid`), sql`, `)})`)) {
        names.set(String(r.id), { name: String(r.name ?? ''), slug: String(r.slug ?? '') });
      }
    }
    if (f.search?.trim()) {
      const q = f.search.trim().toLowerCase();
      productIds = productIds.filter((id) => (names.get(id)?.name ?? '').toLowerCase().includes(q) || (groups.get(id) ?? []).some((i) => i.newAlt.toLowerCase().includes(q)));
    }
    const pageIds = productIds.slice((page - 1) * pageSize, page * pageSize);
    const products = pageIds.map((id) => ({
      productId: id,
      name: names.get(id)?.name ?? '',
      slug: names.get(id)?.slug ?? '',
      images: (groups.get(id) ?? []).sort((a, b) => a.position - b.position),
    }));
    const allImages = [...groups.values()].flat();
    return {
      page,
      pageSize,
      totalProducts: productIds.length,
      totals: {
        drafts: allImages.filter((i) => i.status === 'draft').length,
        needsManual: allImages.filter((i) => i.status === NEEDS_MANUAL).length,
        highConfidence: allImages.filter((i) => i.highConfidence).length,
        withIssues: allImages.filter((i) => i.issues.length).length,
      },
      pageHighConfidenceDraftIds: products.flatMap((p) => p.images.filter((i) => i.highConfidence).map((i) => i.draftId)),
      products,
    };
  }

  private async loadDraft(draftId: string) {
    const [row] = await this.repo.rows(sql`
      SELECT id, status, entity_type, entity_id, content FROM ai_generated_content
      WHERE id = ${draftId}::uuid AND content_type = ${ALT_CONTENT_TYPE} AND entity_type IN (${ASSET_ENTITY}, ${LEGACY_ENTITY}) LIMIT 1`);
    if (!row) throw new NotFoundException('Alt-text draft not found');
    const payload = parse(row.content);
    if (!payload) throw new ConflictException('Draft content is unreadable');
    return { row, payload };
  }

  /**
   * Approve one draft. An edited text is what gets approved. A "needs manual"
   * item can only be approved with text a person typed (or as decorative).
   */
  async approve(draftId: string, opts: { alt?: string; decorative?: boolean; userId?: string }) {
    const { row, payload } = await this.loadDraft(draftId);
    const status = String(row.status);
    if (status !== 'draft' && status !== NEEDS_MANUAL) throw new ConflictException(`Draft is already ${status}`);
    const edited = opts.alt !== undefined && opts.alt.trim() !== String(payload.alt ?? '').trim();
    const decorative = opts.decorative ?? (edited ? false : payload.decorative === true);
    if (status === NEEDS_MANUAL && !edited && !decorative) throw new BadRequestException('This photo needs a person: type the alt text (or mark it decorative) before approving');
    const alt = decorative ? '' : (opts.alt ?? String(payload.alt ?? ''));
    return this.apply.applyApprovedAlt({ kind: row.entity_type === LEGACY_ENTITY ? 'legacy' : 'asset', id: String(row.entity_id) }, alt, opts.userId, {
      draftId,
      source: 'bulk_review',
      decorative,
      draftPayload: { ...payload, decorative, editedByReviewer: edited },
    });
  }

  async approveMany(draftIds: string[], userId?: string, opts: { onlyHighConfidence?: boolean } = {}) {
    const approved: string[] = [];
    const skipped: Array<{ draftId: string; reason: string }> = [];
    for (const draftId of [...new Set(draftIds)].slice(0, 300)) {
      try {
        const { row, payload } = await this.loadDraft(draftId);
        if (String(row.status) !== 'draft') {
          skipped.push({ draftId, reason: String(row.status) === NEEDS_MANUAL ? 'needs a person' : `already ${String(row.status)}` });
          continue;
        }
        if (opts.onlyHighConfidence && !isHighConfidence(payload, 'draft')) {
          skipped.push({ draftId, reason: 'not high confidence' });
          continue;
        }
        await this.approve(draftId, { userId });
        approved.push(draftId);
      } catch (err) {
        skipped.push({ draftId, reason: err instanceof Error ? err.message : String(err) });
      }
    }
    return { approved: approved.length, approvedIds: approved, skipped };
  }

  /** "Approve all for this product": every ready draft (needs-manual items stay). */
  async approveProduct(productId: string, userId?: string) {
    const rows = await this.undecided(productId);
    return this.approveMany(rows.filter((r) => String(r.status) === 'draft').map((r) => String(r.id)), userId);
  }

  async reject(draftId: string, reason?: string, userId?: string) {
    const { payload } = await this.loadDraft(draftId);
    const stored = { ...payload, rejectedReason: reason?.trim().slice(0, 300) || null, rejectedBy: userId ?? null };
    const rows = await this.repo.rows(sql`
      UPDATE ai_generated_content SET status = 'rejected', content = ${JSON.stringify(stored)}, updated_at = now()
      WHERE id = ${draftId}::uuid AND status IN ('draft', ${NEEDS_MANUAL}) RETURNING id`);
    if (!rows.length) throw new ConflictException('Draft was already decided');
    return { draftId, status: 'rejected' };
  }

  /**
   * Every image the model flagged (watermark, other brand's logo, promo text,
   * low resolution, wrong product, duplicate...), latest result per image,
   * grouped by issue with Merchant-Center blockers first.
   */
  async qualityReport() {
    const rows = await this.repo.rows(sql`
      SELECT DISTINCT ON (d.entity_type, d.entity_id) d.entity_type, d.entity_id, d.content, d.created_at,
        COALESCE(ma.public_url, pi.url) AS url, p.name AS product_name, p.slug AS product_slug
      FROM ai_generated_content d
      LEFT JOIN media_assets ma ON d.entity_type = ${ASSET_ENTITY} AND ma.id = d.entity_id
      LEFT JOIN product_images pi ON d.entity_type = ${LEGACY_ENTITY} AND pi.id = d.entity_id
      LEFT JOIN products p ON d.content LIKE '{%' AND p.id::text = d.content::jsonb->>'productId'
      WHERE d.content_type = ${ALT_CONTENT_TYPE} AND d.entity_type IN (${ASSET_ENTITY}, ${LEGACY_ENTITY})
        AND d.status <> 'superseded' AND d.content LIKE '{%' AND (ma.id IS NOT NULL OR pi.id IS NOT NULL)
      ORDER BY d.entity_type, d.entity_id, d.created_at DESC`);
    const byIssue = new Map<string, Array<{ productId: string; productName: string; productSlug: string; imageUrl: string; position: number; note: string }>>();
    for (const r of rows) {
      const p = parse(r.content);
      if (!p) continue;
      for (const issue of arr(p.issues)) {
        const list = byIssue.get(issue) ?? [];
        list.push({
          productId: String(p.productId),
          productName: String(r.product_name ?? ''),
          productSlug: String(r.product_slug ?? ''),
          imageUrl: String(r.url ?? ''),
          position: Number((p.target as { position?: number } | undefined)?.position ?? 0),
          note: String(p.note ?? ''),
        });
        byIssue.set(issue, list);
      }
    }
    const rank = (i: string) => (ISSUE_ORDER.indexOf(i) === -1 ? 99 : ISSUE_ORDER.indexOf(i));
    return [...byIssue.entries()]
      .sort((a, b) => rank(a[0]) - rank(b[0]))
      .map(([issue, images]) => ({ issue, merchantCenterRisk: ['watermark', 'promotional_text_overlay', 'other_brand_logo'].includes(issue), count: images.length, images }));
  }

  async qualityCsv(): Promise<string> {
    const groups = await this.qualityReport();
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = ['issue,merchant_center_risk,product_name,product_slug,image_position,image_url,note'];
    for (const g of groups) for (const i of g.images) lines.push([g.issue, g.merchantCenterRisk, i.productName, i.productSlug, i.position, i.imageUrl, i.note].map(esc).join(','));
    return lines.join('\n');
  }
}
