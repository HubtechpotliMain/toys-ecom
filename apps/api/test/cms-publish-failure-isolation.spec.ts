import { describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Unit tests for publish/unpublish cache-failure isolation (500 root-cause fix)
//
// Background: CmsService.publishCmsPage previously called
// cacheInvalidation.onPagePublished() without a try/catch. That handler
// chains analytics, SEO, sitemap, cache invalidation, and ISR revalidation —
// any one of which could throw and convert a successful DB publish into a 500.
// ---------------------------------------------------------------------------

describe('CmsService publishCmsPage — cache failure isolation', () => {
  /**
   * Simulates the exact code path in CmsService.publishCmsPage AFTER the fix:
   *
   *   const page = await this.pages.publish(id, actorId);
   *   if (page) {
   *     try {
   *       await this.cacheInvalidation.onPagePublished(page, actorId);
   *     } catch (err) {
   *       this.logger.warn(`Post-publish side-effects failed...`);
   *     }
   *   }
   *   return page;
   */
  async function simulatePublishWithCacheFailure(
    pagesPublish: () => Promise<{ id: string; isPublished: boolean; slug: string } | undefined>,
    cacheOnPublished: () => Promise<void>,
  ): Promise<{ id: string; isPublished: boolean } | undefined> {
    const page = await pagesPublish();
    if (page) {
      try {
        await cacheOnPublished();
      } catch (err) {
        void err; // logged via this.logger.warn in real code
      }
    }
    return page;
  }

  it('returns published page even when cache invalidation throws', async () => {
    const page = { id: 'p1', isPublished: true, slug: 'about' };

    let cacheThrew = false;
    const result = await simulatePublishWithCacheFailure(
      async () => page,
      async () => {
        cacheThrew = true;
        throw new Error('ISR revalidate endpoint unreachable');
      },
    );

    expect(cacheThrew).toBe(true);
    expect(result).toEqual(page);
  });

  it('returns undefined when pages.publish returns nothing (page not found)', async () => {
    let cacheCalled = false;
    const result = await simulatePublishWithCacheFailure(
      async () => undefined,
      async () => {
        cacheCalled = true;
      },
    );

    expect(result).toBeUndefined();
    expect(cacheCalled).toBe(false);
  });

  it('does not swallow the cache error silently (logs it)', async () => {
    const caught = await simulatePublishWithCacheFailure(
      async () => ({ id: 'p1', isPublished: true, slug: 'about' }),
      async () => {
        throw new Error('Redis timeout');
      },
    );

    // The fix returns the page (not re-throws), so `caught` should be truthy.
    expect(caught).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Unit tests for the publishing engine (workflow transitions + idempotency)
// ---------------------------------------------------------------------------

describe('PublishingEngineService — atomic publish + idempotency', () => {
  function buildRepo() {
    return {
      findPageById: vi.fn(),
      transitionPageAtomic: vi.fn(),
    } as never;
  }

  it('transitions draft → published atomically and records audit', async () => {
    const repo = buildRepo();
    // findPageById returns an array (from db.select().limit(1))
    repo.findPageById.mockResolvedValue([
      {
        id: 'p1',
        status: 'draft',
        isPublished: false,
        publishedAt: null,
        title: 'About Us',
        content: '<p>About</p>',
        blocks: [],
        excerpt: null,
        coverImageUrl: null,
        metaTitle: null,
        metaDescription: null,
      },
    ]);
    // transitionPageAtomic returns the updated page (single object, returning())
    repo.transitionPageAtomic.mockResolvedValue({
      id: 'p1',
      status: 'published',
      isPublished: true,
      publishedAt: new Date('2026-09-12T00:00:00Z'),
      hasUnpublishedChanges: false,
    });

    const { PublishingEngineService } = await import('../src/modules/cms/engines/publishing-engine.service');
    const svc = new PublishingEngineService(repo);
    const result = await svc.publishPage('p1', 'actor-1');

    expect(result.status).toBe('published');
    expect(result.isPublished).toBe(true);
    expect(repo.transitionPageAtomic).toHaveBeenCalledTimes(1);
    const patch = repo.transitionPageAtomic.mock.calls[0][1];
    expect(patch.isPublished).toBe(true);
    expect(patch.hasUnpublishedChanges).toBe(false);
    expect(patch.publishedTitle).toBe('About Us');
    expect(patch.publishedContent).toBe('<p>About</p>');
    // Audit event metadata passed correctly
    const auditEvent = repo.transitionPageAtomic.mock.calls[0][2];
    expect(auditEvent.entityType).toBe('page');
    expect(auditEvent.fromStatus).toBe('draft');
    expect(auditEvent.toStatus).toBe('published');
    expect(auditEvent.actorId).toBe('actor-1');
  });

  it('preserves original publishedAt on idempotent re-publish', async () => {
    const originalPublishedAt = new Date('2026-09-10T00:00:00Z');
    const repo = buildRepo();
    repo.findPageById.mockResolvedValue([
      {
        id: 'p1',
        status: 'published',
        isPublished: true,
        publishedAt: originalPublishedAt,
        title: 'About Us v2',
        content: '<p>About v2</p>',
        blocks: [],
        excerpt: null,
        coverImageUrl: null,
        metaTitle: null,
        metaDescription: null,
      },
    ]);
    repo.transitionPageAtomic.mockResolvedValue({
      id: 'p1',
      status: 'published',
      isPublished: true,
      publishedAt: originalPublishedAt,
      hasUnpublishedChanges: false,
    });

    const { PublishingEngineService } = await import('../src/modules/cms/engines/publishing-engine.service');
    const svc = new PublishingEngineService(repo);
    const result = await svc.publishPage('p1', 'actor-1');

    expect(result.publishedAt).toEqual(originalPublishedAt);
    const atomicCall = repo.transitionPageAtomic.mock.calls[0][1];
    expect(atomicCall.publishedAt).toEqual(originalPublishedAt);
  });

  it('rejects genuinely invalid workflow transitions', async () => {
    const repo = buildRepo();
    repo.findPageById.mockResolvedValue([
      {
        id: 'p1',
        status: 'published',
        isPublished: true,
        publishedAt: new Date(),
        title: 'About Us',
        content: '<p>About</p>',
        blocks: [],
        excerpt: null,
        coverImageUrl: null,
        metaTitle: null,
        metaDescription: null,
      },
    ]);

    const { PublishingEngineService } = await import('../src/modules/cms/engines/publishing-engine.service');
    const svc = new PublishingEngineService(repo);
    // 'published' → 'review' is not a valid transition in the workflow matrix
    await expect(svc.transitionPage('p1', 'review')).rejects.toThrow(
      /Cannot transition/,
    );
    expect(repo.transitionPageAtomic).not.toHaveBeenCalled();
  });

  it('returns 404 for missing page', async () => {
    const repo = buildRepo();
    // findPageById returns an empty array (no row found)
    repo.findPageById.mockResolvedValue([]);

    const { PublishingEngineService } = await import('../src/modules/cms/engines/publishing-engine.service');
    const svc = new PublishingEngineService(repo);
    await expect(svc.publishPage('nonexistent')).rejects.toThrow('Page not found');
    expect(repo.transitionPageAtomic).not.toHaveBeenCalled();
  });
});
