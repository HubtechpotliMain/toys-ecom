import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { slugify } from '@repo/utils';
import { TranslationAiService } from '../../ai/services/translation-ai.service';
import { CmsRepository } from '../cms.repository';
import { CMS_LOCALES, type CmsPageBlock } from '../cms.constants';

@Injectable()
export class LocalizationEngineService {
  constructor(
    private readonly repo: CmsRepository,
    private readonly translationAi: TranslationAiService,
  ) {}

  listLocales() {
    return CMS_LOCALES.map((code) => ({ code, label: code.toUpperCase() }));
  }

  listTranslations(pageId: string) {
    return this.repo.listTranslations(pageId);
  }

  async upsertTranslation(
    pageId: string,
    locale: string,
    data: Record<string, unknown>,
  ) {
    if (!CMS_LOCALES.includes(locale as never) && locale.length < 2) {
      throw new BadRequestException('Invalid locale');
    }
    const [page] = await this.repo.findPageById(pageId);
    if (!page) throw new NotFoundException('Page not found');

    const [existing] = await this.repo.findTranslation(pageId, locale);
    const payload = {
      pageId,
      locale,
      title: String(data.title ?? existing?.title ?? page.title),
      slug: String(data.slug ?? existing?.slug ?? `${page.slug}-${locale}`),
      content: String(data.content ?? existing?.content ?? page.content),
      blocks: (data.blocks as CmsPageBlock[]) ?? (existing?.blocks as CmsPageBlock[]) ?? page.blocks,
      excerpt: (data.excerpt as string) ?? existing?.excerpt ?? page.excerpt,
      metaTitle: (data.metaTitle as string) ?? existing?.metaTitle ?? page.metaTitle,
      metaDescription:
        (data.metaDescription as string) ?? existing?.metaDescription ?? page.metaDescription,
      status: String(data.status ?? existing?.status ?? 'draft'),
      isPublished: Boolean(data.isPublished ?? existing?.isPublished ?? false),
      translationStatus: String(data.translationStatus ?? existing?.translationStatus ?? 'draft'),
      sourceLocale: String(data.sourceLocale ?? existing?.sourceLocale ?? page.locale),
      publishedAt: data.isPublished ? new Date() : existing?.publishedAt ?? null,
    };

    if (existing) {
      const [row] = await this.repo.updateTranslation(existing.id, payload as never);
      return row;
    }
    const [row] = await this.repo.createTranslation(payload as never);
    return row;
  }

  async publishTranslation(pageId: string, locale: string) {
    const [row] = await this.repo.findTranslation(pageId, locale);
    if (!row) throw new NotFoundException('Translation not found');
    const [updated] = await this.repo.updateTranslation(row.id, {
      isPublished: true,
      status: 'published',
      translationStatus: 'published',
      publishedAt: new Date(),
    } as never);
    return updated;
  }

  /** AI-assisted draft translation of title + content + meta */
  async aiTranslatePage(pageId: string, targetLocale: string, adminUserId: string) {
    const [page] = await this.repo.findPageById(pageId);
    if (!page) throw new NotFoundException('Page not found');

    const titleRes = await this.translationAi.translate(
      {
        text: page.title,
        sourceLocale: page.locale || 'en',
        targetLocale,
        contentType: 'cms.page.title',
        entityType: 'cms_page',
        entityId: pageId,
      },
      adminUserId,
    );

    const contentRes = await this.translationAi.translate(
      {
        text: page.content || page.title,
        sourceLocale: page.locale || 'en',
        targetLocale,
        contentType: 'cms.page.content',
        entityType: 'cms_page',
        entityId: pageId,
      },
      adminUserId,
    );

    const metaRes = page.metaDescription
      ? await this.translationAi.translate(
          {
            text: page.metaDescription,
            sourceLocale: page.locale || 'en',
            targetLocale,
            contentType: 'cms.page.meta',
            entityType: 'cms_page',
            entityId: pageId,
          },
          adminUserId,
        )
      : null;

    const translated = await this.upsertTranslation(pageId, targetLocale, {
      title: titleRes.translated,
      slug: `${slugify(titleRes.translated)}-${targetLocale}`,
      content: contentRes.translated,
      metaTitle: titleRes.translated,
      metaDescription: metaRes?.translated ?? null,
      translationStatus: 'review',
      status: 'draft',
      isPublished: false,
      sourceLocale: page.locale,
    });

    return {
      translation: translated,
      correlationIds: [titleRes.correlationId, contentRes.correlationId, metaRes?.correlationId].filter(Boolean),
    };
  }

  /** hreflang alternate links for a page */
  async buildHreflang(pageId: string, baseUrl = 'https://khilonaJunction.example') {
    const [page] = await this.repo.findPageById(pageId);
    if (!page) throw new NotFoundException('Page not found');
    const translations = await this.repo.listTranslations(pageId);

    const links: Array<{ hreflang: string; href: string }> = [
      { hreflang: page.locale || 'en', href: `${baseUrl}/${page.slug}` },
      { hreflang: 'x-default', href: `${baseUrl}/${page.slug}` },
    ];

    for (const t of translations) {
      if (!t.isPublished) continue;
      links.push({
        hreflang: t.locale,
        href: `${baseUrl}/${t.locale}/${t.slug}`,
      });
    }
    return links;
  }

  async resolvePublished(slug: string, locale = 'en') {
    if (locale && locale !== 'en') {
      const [tr] = await this.repo.findPublishedTranslationBySlug(slug, locale);
      if (tr) {
        const [page] = await this.repo.findPageById(tr.pageId);
        if (!page) return null;
        return {
          ...page,
          locale: tr.locale,
          title: tr.title,
          slug: tr.slug,
          content: tr.content,
          blocks: tr.blocks,
          metaTitle: tr.metaTitle,
          metaDescription: tr.metaDescription,
          translationId: tr.id,
        };
      }
    }
    const [page] = await this.repo.findPublishedPageBySlugLocale(slug, locale);
    if (page) return page;
    const [fallback] = await this.repo.findPublishedPageBySlug(slug);
    return fallback ?? null;
  }
}
