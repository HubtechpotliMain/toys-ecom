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
      patch.publishedAt = new Date();
    }
    if (toStatus === 'archived' || toStatus === 'draft') {
      if (fromStatus === 'published') {
        patch.isPublished = false;
      }
    }

    const [updated] = await this.repo.updatePage(pageId, patch as never);
    await this.repo.insertPublishEvent({
      entityType: 'page',
      entityId: pageId,
      fromStatus,
      toStatus,
      actorId: actorId ?? null,
      notes: notes ?? null,
    });

    return updated;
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
