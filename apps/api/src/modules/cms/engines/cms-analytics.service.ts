import { Injectable } from '@nestjs/common';
import { CmsRepository } from '../cms.repository';
import { AnalyticsEventPublisher } from '../../analytics/events/analytics-event.publisher';

@Injectable()
export class CmsAnalyticsService {
  constructor(
    private readonly repo: CmsRepository,
    private readonly analyticsEvents: AnalyticsEventPublisher,
  ) {}

  track(input: {
    entityType: string;
    entityId: string;
    eventType: string;
    locale?: string;
    path?: string;
    sessionId?: string;
    userId?: string;
    meta?: Record<string, unknown>;
  }) {
    const row = this.repo.insertContentEvent({
      entityType: input.entityType,
      entityId: input.entityId,
      eventType: input.eventType,
      locale: input.locale ?? 'en',
      path: input.path ?? null,
      sessionId: input.sessionId ?? null,
      userId: input.userId ?? null,
      meta: input.meta ?? {},
    } as never);

    const eventName =
      input.entityType === 'blog' || input.eventType === 'blog_view'
        ? 'blog.viewed'
        : input.eventType === 'page_view' || input.entityType === 'page'
          ? 'cms.page_viewed'
          : input.eventType === 'banner_click'
            ? 'banner.clicked'
            : input.eventType === 'banner_impression'
              ? 'banner.impressed'
              : null;

    if (eventName) {
      this.analyticsEvents.emit({
        eventName,
        userId: input.userId,
        sessionId: input.sessionId,
        sourceModule: 'cms',
        properties: {
          entityType: input.entityType,
          entityId: input.entityId,
          path: input.path,
          locale: input.locale,
          ...(input.meta ?? {}),
        },
      });
    }

    return row;
  }

  dashboard(days = 30) {
    return this.repo.getContentAnalytics(days);
  }

  auditLog(opts?: { entityType?: string; entityId?: string; limit?: number }) {
    return this.repo.listPublishEvents(opts);
  }
}
