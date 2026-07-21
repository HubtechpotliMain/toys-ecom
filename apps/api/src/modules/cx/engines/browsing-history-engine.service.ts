import { Injectable } from '@nestjs/common';
import { CxRepository } from '../cx.repository';
import { CX_BROWSE_HISTORY_LIMIT, CX_RECENT_SEARCH_LIMIT } from '../cx.constants';
import { CxEventPublisher } from '../events/cx-event.publisher';
import type { CxBrowseEntityType } from '../cx.constants';

@Injectable()
export class BrowsingHistoryEngineService {
  constructor(
    private readonly repo: CxRepository,
    private readonly events: CxEventPublisher,
  ) {}

  track(
    entityType: CxBrowseEntityType | string,
    entityId: string,
    opts: {
      userId?: string;
      guestId?: string;
      entitySlug?: string;
      label?: string;
      metadata?: Record<string, unknown>;
    } = {},
  ) {
    void this.repo.insertBrowse({
      userId: opts.userId ?? null,
      guestId: opts.guestId ?? null,
      entityType,
      entityId,
      entitySlug: opts.entitySlug ?? null,
      label: opts.label ?? null,
      metadata: opts.metadata ?? {},
    });

    const eventType =
      entityType === 'product'
        ? 'product.viewed'
        : entityType === 'category'
          ? 'category.viewed'
          : entityType === 'brand'
            ? 'brand.viewed'
            : entityType === 'collection'
              ? 'collection.viewed'
              : 'product.viewed';

    this.events.emit({
      eventType,
      userId: opts.userId,
      guestId: opts.guestId,
      payload: {
        entityId,
        entityType,
        slug: opts.entitySlug,
        label: opts.label,
        ...(opts.metadata ?? {}),
      },
    });

    return { ok: true };
  }

  list(opts: { userId?: string; guestId?: string; entityType?: string; limit?: number }) {
    return this.repo.listBrowse({
      userId: opts.userId,
      guestId: opts.guestId,
      entityType: opts.entityType,
      limit: opts.limit ?? CX_BROWSE_HISTORY_LIMIT,
    });
  }

  trackSearch(
    query: string,
    opts: { userId?: string; guestId?: string; resultCount?: number } = {},
  ) {
    void this.repo.insertSearch({
      userId: opts.userId ?? null,
      guestId: opts.guestId ?? null,
      query,
      resultCount: opts.resultCount ?? null,
    });
    this.events.emit({
      eventType: 'search.performed',
      userId: opts.userId,
      guestId: opts.guestId,
      payload: { query, resultCount: opts.resultCount },
    });
    return { ok: true };
  }

  listSearches(opts: { userId?: string; guestId?: string; limit?: number }) {
    return this.repo.listSearches({
      userId: opts.userId,
      guestId: opts.guestId,
      limit: opts.limit ?? CX_RECENT_SEARCH_LIMIT,
    });
  }
}
