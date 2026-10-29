import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AiRepository } from '../ai.repository';
import { PimService } from '../../pim/pim.service';
import { AuditService } from '../../audit/audit.service';

/** Hard limits (storage-safe). The 30-65 / 70-165 guidance is shown to reviewers as warnings only. */
const META_LIMITS = { meta_title: 255, meta_description: 1000 } as const;

@Injectable()
export class AiContentService {
  constructor(
    private readonly repo: AiRepository,
    private readonly pim: PimService,
    private readonly audit: AuditService,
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
      }
      // 'translation' is applied by TranslationAiService; nothing to write here.
    } else if (draft.entityType === 'product_image' && draft.contentType === 'alt_text') {
      await this.repo.updateProductImageAlt(draft.entityId, content);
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
