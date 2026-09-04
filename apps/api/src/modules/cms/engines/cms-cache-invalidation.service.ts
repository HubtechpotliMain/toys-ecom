import { Injectable, Logger } from '@nestjs/common';
import { SeoService } from '../../seo/seo.service';
import { CmsAnalyticsService } from './cms-analytics.service';
import { CacheEngineService } from '../../performance/engines/cache-engine.service';
import { CatalogCacheService } from '../../catalog/catalog-cache.service';

@Injectable()
export class CmsCacheInvalidationService {
  private readonly logger = new Logger(CmsCacheInvalidationService.name);

  constructor(
    private readonly seo: SeoService,
    private readonly analytics: CmsAnalyticsService,
    private readonly cacheEngine: CacheEngineService,
    private readonly catalogCache: CatalogCacheService,
  ) {}

  /** Invalidate CMS + search caches after content mutations */
  async invalidateContent(triggeredBy: string, actorId?: string) {
    await Promise.all([
      this.cacheEngine.invalidateCmsContent(triggeredBy, actorId),
      this.cacheEngine.invalidateSearchCache(triggeredBy, actorId),
      // The homepage payload is cached under the catalog prefix, so the CMS
      // namespace sweep above does not reach it. Targeted rather than a
      // namespace wipe, which would also evict every cached product listing.
      this.catalogCache.invalidateKey('homepage:v1'),
    ]);
  }

  /** Side effects after CMS publish / unpublish */
  async onPagePublished(page: {
    id: string;
    slug: string;
    locale?: string | null;
    metaTitle?: string | null;
    metaDescription?: string | null;
    title?: string;
    isPublished?: boolean;
  }, actorId?: string) {
    const path = page.locale && page.locale !== 'en'
      ? `/${page.locale}/${page.slug}`
      : `/${page.slug}`;

    try {
      await this.seo.upsertMetadata({
        entityType: 'cms_page',
        entityId: page.id,
        path: page.slug === 'home' || page.slug === 'homepage' ? '/' : path,
        metaTitle: page.metaTitle ?? page.title ?? null,
        metaDescription: page.metaDescription ?? null,
      } as never);
    } catch (err) {
      this.logger.warn(`SEO upsert failed for page ${page.id}: ${err}`);
    }

    try {
      await this.seo.enqueueSitemap('cms_page', page.id);
    } catch (err) {
      this.logger.warn(`Sitemap enqueue failed: ${err}`);
    }

    await this.analytics.track({
      entityType: 'page',
      entityId: page.id,
      eventType: page.isPublished === false ? 'unpublish' : 'publish',
      locale: page.locale ?? 'en',
      path,
      userId: actorId,
    });

    await this.revalidateStorefront([
      'cms',
      `cms-page-${page.slug}`,
      page.slug === 'home' || page.slug === 'homepage' ? 'homepage' : '',
    ].filter(Boolean));

    await this.invalidateContent('cms_page_published', actorId);
  }

  /** Side effects after policy create / update / delete */
  async onPolicyChanged(policy: {
    id: string;
    slug: string;
    title?: string;
    isActive?: boolean;
  }) {
    const path = `/policies/${policy.slug}`;

    try {
      await this.seo.upsertMetadata({
        entityType: 'policy',
        entityId: policy.id,
        path,
        metaTitle: policy.title ?? null,
        metaDescription: null,
      } as never);
    } catch (err) {
      this.logger.warn(`SEO upsert failed for policy ${policy.id}: ${err}`);
    }

    try {
      await this.seo.enqueueSitemap('policy', policy.id);
    } catch (err) {
      this.logger.warn(`Sitemap enqueue failed: ${err}`);
    }

    await this.revalidateStorefront([
      'cms',
      `cms-policy-${policy.slug}`,
      'policies',
    ]);

    await this.invalidateContent('cms_policy_changed');
  }

  /**
   * Side effects after blog create / update / publish / unpublish / delete.
   *
   * Blogs had no handler at all: publishing a post only bumped the internal API
   * cache, so the storefront kept serving the previous ISR render for up to its
   * 60s revalidate window with no way to push the change through. Pages and
   * policies have had this since they were built.
   */
  async onBlogChanged(blog: { id: string; slug: string; title?: string; isPublished?: boolean }) {
    const path = `/blog/${blog.slug}`;

    try {
      await this.seo.upsertMetadata({
        entityType: 'blog',
        entityId: blog.id,
        path,
        metaTitle: blog.title ?? null,
        metaDescription: null,
      } as never);
    } catch (err) {
      this.logger.warn(`SEO upsert failed for blog ${blog.id}: ${err}`);
    }

    try {
      await this.seo.enqueueSitemap('blog', blog.id);
    } catch (err) {
      this.logger.warn(`Sitemap enqueue failed: ${err}`);
    }

    await this.revalidateStorefront(['cms', `cms-blog-${blog.slug}`, 'blogs']);
    await this.invalidateContent('cms_blog_changed');
  }

  async revalidateStorefront(tags: string[]) {
    const webUrl = process.env.WEB_URL ?? process.env.STOREFRONT_URL ?? 'http://localhost:3000';
    const secret = process.env.REVALIDATE_SECRET ?? process.env.JWT_ACCESS_SECRET ?? '';
    if (!secret) {
      this.logger.debug('Skipping ISR revalidate — no REVALIDATE_SECRET');
      return { skipped: true };
    }

    const results: Array<{ tag: string; ok: boolean }> = [];
    for (const tag of tags) {
      try {
        // Sent as a header, not a query param — the secret otherwise ends up
        // verbatim in access logs / CDN logs / error-monitoring breadcrumbs.
        const url = `${webUrl.replace(/\/$/, '')}/api/revalidate?tag=${encodeURIComponent(tag)}`;
        const res = await fetch(url, { method: 'POST', headers: { 'x-revalidate-secret': secret } });
        results.push({ tag, ok: res.ok });
        if (!res.ok) this.logger.warn(`Revalidate ${tag} → ${res.status}`);
      } catch (err) {
        this.logger.warn(`Revalidate ${tag} failed: ${err}`);
        results.push({ tag, ok: false });
      }
    }
    return { results };
  }
}
