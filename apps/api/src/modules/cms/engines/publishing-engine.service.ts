import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CmsRepository } from '../cms.repository';
import { CMS_WORKFLOW_TRANSITIONS } from '../cms.constants';

const PUBLISH_LOG_CTX = 'CmsPublishingEngine';

@Injectable()
export class PublishingEngineService {
  constructor(private readonly repo: CmsRepository) {
  }

  canTransition(from: string, to: string) {
    const allowed = CMS_WORKFLOW_TRANSITIONS[from] ?? [];
    return allowed.includes(to);
  }

  async transitionPage(
    pageId: string,
    toStatus: string,
    actorId?: string,
    notes?: string,
  ) {
    const [page] = await this.repo.findPageById(pageId);
    if (!page) throw new NotFoundException('Page not found');

    const fromStatus = page.status;
    if (!this.canTransition(fromStatus, toStatus) && fromStatus !== toStatus) {
      throw new BadRequestException(`Cannot transition from ${fromStatus} to ${toStatus}`);
    }

    const patch: Record<string, unknown> = {
      status: toStatus,
      updatedBy: actorId,
    };

    if (toStatus === 'published') {
      patch.isPublished = true;
      patch.publishedAt = page.isPublished && page.publishedAt ? page.publishedAt : new Date();
      patch.publishedTitle = page.title;
      patch.publishedContent = page.content;
      patch.publishedBlocks = page.blocks;
      patch.publishedExcerpt = page.excerpt;
      patch.publishedCoverImageUrl = page.coverImageUrl;
      patch.publishedMetaTitle = page.metaTitle;
      patch.publishedMetaDescription = page.metaDescription;
      patch.hasUnpublishedChanges = false;
    }
    if (toStatus === 'archived' || toStatus === 'draft') {
      if (fromStatus === 'published') {
        patch.isPublished = false;
        patch.hasUnpublishedChanges = true;
      }
    }

    const result = await this.repo.transitionPageAtomic(pageId, patch, {
      entityType: 'page',
      entityId: pageId,
      fromStatus,
      toStatus,
      actorId: actorId ?? null,
      notes: notes ?? null,
    } as never);

    this.logSuccess(page, fromStatus, toStatus, result as { publishedAt?: string | Date });

    return result;
  }

  private logSuccess(
    page: { slug: string; version: number; status: string },
    fromStatus: string,
    toStatus: string,
    result: { publishedAt?: string | Date },
  ) {
    const publishedAt = result.publishedAt instanceof Date
      ? result.publishedAt.toISOString()
      : String(result.publishedAt ?? 'null');
    Logger.log(
      `Page ${page.slug} (v${page.version}) transitioned from ${fromStatus} to ${toStatus}, publishedAt=${publishedAt}`,
      PUBLISH_LOG_CTX,
    );
  }

  async publishPage(pageId: string, actorId?: string) {
    return this.transitionPage(pageId, 'published', actorId, 'Published');
  }

  async unpublishPage(pageId: string, actorId?: string) {
    return this.transitionPage(pageId, 'draft', actorId, 'Unpublished');
  }

  async submitForReview(pageId: string, actorId?: string) {
    return this.transitionPage(pageId, 'review', actorId, 'Submitted for review');
  }
}
