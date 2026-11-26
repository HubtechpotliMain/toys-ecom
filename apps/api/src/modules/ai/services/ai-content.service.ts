import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { AiRepository } from '../ai.repository';
import { AltApplyService } from '../claude/alt-gallery/alt-apply.service';
import { AltGalleryRepository } from '../claude/alt-gallery/alt-gallery.repository';
import { PimService } from '../../pim/pim.service';
import { AuditService } from '../../audit/audit.service';

/** Hard limits (storage-safe). The 30-65 / 70-165 guidance is shown to reviewers as warnings only. */
const META_LIMITS = { meta_title: 255, meta_description: 1000 } as const;

/** Content-pack drafts stored as JSON lists, written to one PIM content section each. */
const JSON_SECTIONS = { key_features: 'key_features', faqs: 'faqs' } as const;

function parseSectionItems(contentType: keyof typeof JSON_SECTIONS, content: string): unknown[] {
  let items: unknown;
  try {
    items = JSON.parse(content);
  } catch {
    throw new BadRequestException(`${contentType} must be a JSON list`);
  }
  if (!Array.isArray(items) || !items.length) throw new BadRequestException(`${contentType} must be a non-empty list`);
  const keys = contentType === 'faqs' ? ['question', 'answer'] : ['title', 'description'];
  for (const item of items) {
    if (!item || typeof item !== 'object') throw new BadRequestException(`Every ${contentType} item must be an object`);
    for (const k of keys) {
      const v = (item as Record<string, unknown>)[k];
      if (typeof v !== 'string' || (k !== 'description' && !v.trim())) {
        throw new BadRequestException(`Every ${contentType} item needs a text "${k}"`);
      }
    }
  }
  return items.map((item) => Object.fromEntries(keys.map((k) => [k, String((item as Record<string, unknown>)[k]).trim()])));
}

@Injectable()
export class AiContentService {
  constructor(
    private readonly repo: AiRepository,
    private readonly pim: PimService,
    private readonly audit: AuditService,
    @Optional() private readonly altApply?: AltApplyService,
    @Optional() private readonly altRepo?: AltGalleryRepository,
  ) {}

  listPending(limit = 50) {
    return this.repo.listPending(limit);
  }

  /**
   * Approve = apply to the product, then mark the draft approved. Applying first means a failed
   * write leaves the draft undecided (and reported) instead of "approved" while nothing changed.
   * `editedContent` lets the reviewer correct the AI text before it goes live.
   */
  async approve(id: string, adminUserId: string, editedContent?: string) {
    const draft = await this.repo.findGeneratedContent(id);
    if (!draft || draft.status !== 'draft') {
      throw new NotFoundException('Draft not found or already reviewed');
    }

    const content = (editedContent ?? draft.content).trim();
    if (!content) throw new BadRequestException('Content cannot be empty');
    if (/<[a-z!/][^>]*>/i.test(content)) {
      throw new BadRequestException('Content must be plain text (HTML is not allowed in SEO fields)');
    }

    const isMeta =
      draft.entityType === 'product' &&
      (draft.contentType === 'meta_title' || draft.contentType === 'meta_description');
    if (isMeta) {
      const limit = META_LIMITS[draft.contentType as keyof typeof META_LIMITS];
      if (content.length > limit) {
        throw new BadRequestException(`${draft.contentType} must be at most ${limit} characters`);
      }
    }

    const before = isMeta ? await this.repo.getProductMeta(draft.entityId) : null;
    if (isMeta && !before) throw new NotFoundException('Product not found or deleted');
    // What the field held before this approval, kept in the audit log so any
    // approved AI text can be put back by hand.
    const previous = draft.entityType === 'product' && !isMeta ? await this.previousValue(draft.entityId, draft.contentType) : undefined;

    if (draft.entityType === 'product') {
      if (isMeta) {
        // The storefront reads product_seo first and falls back to products.meta_*
        // (product-view.assembler). Writing only the legacy columns let an existing
        // product_seo value mask the approved text, so go through the PIM write path,
        // which updates product_seo, mirrors to products.meta_* and emits seo.updated.
        await this.pim.upsertSeo(
          draft.entityId,
          draft.contentType === 'meta_title'
            ? { metaTitle: content, generatedByAi: true }
            : { metaDescription: content, generatedByAi: true },
        );
      } else if (draft.contentType === 'name') {
        await this.repo.updateProductContent(draft.entityId, { name: content });
      } else if (draft.contentType === 'short_description') {
        await this.repo.updateProductContent(draft.entityId, { shortDescription: content });
      } else if (draft.contentType === 'description') {
        await this.repo.updateProductContent(draft.entityId, { description: content });
      } else if (draft.contentType === 'product_tags') {
        await this.repo.replaceProductTags(draft.entityId, content);
      } else if (draft.contentType === 'focus_keyword') {
        await this.pim.upsertSeo(draft.entityId, { focusKeyword: content, generatedByAi: true });
      } else if (draft.contentType === 'key_features' || draft.contentType === 'faqs') {
        const items = parseSectionItems(draft.contentType, content);
        await this.pim.upsertContent(draft.entityId, {
          section: JSON_SECTIONS[draft.contentType],
          items,
          generatedByAi: true,
        });
      }
      // 'missing_facts' is a note for the reviewer; approving it only acknowledges it.
      // 'translation' is applied by TranslationAiService; nothing to write here.
    } else if ((draft.entityType === 'product_image' || draft.entityType === 'media_asset') && draft.contentType === 'alt_text') {
      // Used to write product_images.alt only, which the storefront ignores for
      // PIM products. Now it goes through the one alt write path, aimed at the
      // row the storefront reads (a legacy id on a PIM product maps to its asset).
      if (this.altApply && this.altRepo) {
        const located =
          draft.entityType === 'media_asset'
            ? { kind: 'asset' as const, targetId: draft.entityId }
            : await this.altRepo.locateImage(draft.entityId);
        if (!located) throw new NotFoundException('The image this draft was written for no longer exists (it was replaced); reject the draft and generate again');
        await this.altApply.applyApprovedAlt({ kind: located.kind, id: located.targetId }, content, adminUserId, { source: 'legacy_review' });
      } else {
        await this.repo.updateProductImageAlt(draft.entityId, content);
      }
    }

    const [row] = await this.repo.approveGeneratedContent(
      id,
      adminUserId,
      editedContent !== undefined ? content : undefined,
    );
    if (isMeta) {
      await this.repo.supersedeOlderDrafts(draft.entityType, draft.entityId, draft.contentType, id);
    }

    this.audit.recordSafe(
      { adminUserId },
      {
        action: 'ai_seo_draft_approved',
        entityType: draft.entityType,
        entityId: draft.entityId,
        module: 'ai',
        oldValues: isMeta
          ? { [draft.contentType]: before?.[draft.contentType === 'meta_title' ? 'metaTitle' : 'metaDescription'] ?? null }
          : previous !== undefined
            ? { [draft.contentType]: previous }
            : null,
        newValues: {
          [draft.contentType]: content,
          draftId: id,
          editedByReviewer: editedContent !== undefined && editedContent.trim() !== draft.content,
          model: draft.model ?? null,
        },
      },
    );

    return row ?? draft;
  }

  private async previousValue(productId: string, contentType: string): Promise<unknown> {
    if (contentType === 'name' || contentType === 'short_description' || contentType === 'description') {
      const [p] = await this.repo.findProducts([productId]);
      if (!p) throw new NotFoundException('Product not found or deleted');
      return contentType === 'name' ? p.name : contentType === 'short_description' ? p.shortDescription : p.description;
    }
    if (contentType === 'focus_keyword') {
      const seo = await this.pim.seo(productId);
      return (seo as { focusKeyword?: string | null } | null)?.focusKeyword ?? null;
    }
    if (contentType === 'key_features' || contentType === 'faqs') {
      const rows = await this.pim.content(productId);
      return rows.find((r) => r.section === contentType && r.locale === 'en')?.items ?? null;
    }
    return undefined;
  }

  async reject(id: string, adminUserId?: string, reason?: string) {
    const [row] = await this.repo.rejectGeneratedContent(id);
    if (!row) throw new NotFoundException('Draft not found or already reviewed');
    this.audit.recordSafe(
      { adminUserId },
      {
        action: 'ai_seo_draft_rejected',
        entityType: row.entityType,
        entityId: row.entityId,
        module: 'ai',
        reason: reason?.slice(0, 300),
        newValues: { draftId: id, contentType: row.contentType },
      },
    );
    return row;
  }

  createDraft(input: Parameters<AiRepository['createGeneratedContent']>[0]) {
    return this.repo.createGeneratedContent(input);
  }
}
