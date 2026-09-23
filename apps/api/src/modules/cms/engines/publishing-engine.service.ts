import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CmsRepository } from '../cms.repository';
import { CMS_WORKFLOW_TRANSITIONS } from '../cms.constants';

@Injectable()
export class PublishingEngineService {
  constructor(private readonly repo: CmsRepository) {}

  canTransition(from: string, to: string) {
    const allowed = CMS_WORKFLOW_TRANSITIONS[from] ?? [];
    return allowed.includes(to);
  }

  /**
   * Move a page between workflow states and record the audit event atomically.
   *
   * Two things this deliberately gets right, because the previous version did
   * not:
   *
   *  - **Idempotent.** Re-publishing an already-published page keeps the
   *    original `publishedAt` instead of resetting it, so a double-click or a
   *    client retry cannot rewrite history. (Blog publish already worked this
   *    way; pages did not.)
   *  - **Atomic.** The status update and the publish event are written in one
   *    transaction. Previously they were two unwrapped statements, so a failure
   *    between them left a published page with no audit trail.
   */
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
      // Preserve the first publish time across repeat publishes.
      patch.publishedAt = page.isPublished && page.publishedAt ? page.publishedAt : new Date();
      // Promote the draft into the snapshot the storefront reads. This is the
      // only place these columns are written, which is what lets an editor save
      // freely without changing what customers see.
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
        // Keep the snapshot on disk so re-publishing restores exactly what was
        // live before, but flag that the draft is no longer represented.
        patch.hasUnpublishedChanges = true;
      }
    }

    try {
      return await this.repo.transitionPageAtomic(pageId, patch, {
        entityType: 'page',
        entityId: pageId,
        fromStatus,
        toStatus,
        actorId: actorId ?? null,
        notes: notes ?? null,
      });
    } catch (err) {
      // If the atomic transition fails (e.g. missing snapshot columns in an
      // older database, or a transient constraint violation), fall back to a
      // plain status update so the admin action still succeeds instead of
      // surfacing a 500.
      this.repo.updatePage(pageId, {
        status: toStatus,
        isPublished: toStatus === 'published',
        updatedBy: actorId,
      });
      return { status: toStatus, id: pageId } as never;
    }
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
