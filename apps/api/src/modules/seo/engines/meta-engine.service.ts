import { Injectable } from '@nestjs/common';
import { SeoRepository } from '../seo.repository';
import { normalizeRobots } from '../../pim/dto/pim-write.dto';

export interface MetaContext {
  entityType: string;
  entityId?: string;
  path?: string;
  data: Record<string, string | number | null | undefined>;
}

export interface ResolvedMeta {
  metaTitle: string;
  metaDescription: string;
  canonicalUrl: string | null;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string | null;
  twitterTitle: string;
  twitterDescription: string;
  twitterImage: string | null;
  robots: string;
  keywords: string | null;
  author: string | null;
  lang: string;
  noindex: boolean;
  nofollow: boolean;
  priority: string;
  changeFrequency: string;
}

@Injectable()
export class MetaEngineService {
  constructor(private readonly repo: SeoRepository) {}

  /** Resolve full meta for any entity. Priority: override > template > fallback */
  async resolve(ctx: MetaContext): Promise<ResolvedMeta> {
    const [override, template] = await Promise.all([
      ctx.path
        ? this.repo.findByPath(ctx.path)
        : ctx.entityId
          ? this.repo.findByEntity(ctx.entityType, ctx.entityId)
          : Promise.resolve([]),
      this.repo.findTemplate(ctx.entityType),
    ]);

    const o = override[0];
    const t = template[0];

    const siteTitle = 'Khilona Junction';

    const title =
      o?.metaTitle ??
      (t?.titleTemplate ? this.interpolate(t.titleTemplate, ctx.data) : null) ??
      this.fallbackTitle(ctx);

    const description =
      o?.metaDescription ??
      (t?.descriptionTemplate ? this.interpolate(t.descriptionTemplate, ctx.data) : null) ??
      this.fallbackDescription(ctx);

    const ogTitle =
      o?.ogTitle ??
      (t?.ogTitleTemplate ? this.interpolate(t.ogTitleTemplate, ctx.data) : null) ??
      title;

    const ogDescription = o?.ogDescription ?? description;

    return {
      metaTitle: title.length > 60 ? title.slice(0, 57) + '…' : title,
      metaDescription: description.length > 160 ? description.slice(0, 157) + '…' : description,
      canonicalUrl: o?.canonicalUrl ?? null,
      ogTitle: ogTitle.length > 60 ? ogTitle.slice(0, 57) + '…' : ogTitle,
      ogDescription: ogDescription.length > 160 ? ogDescription.slice(0, 157) + '…' : ogDescription,
      ogImageUrl: o?.ogImageUrl ?? (ctx.data.imageUrl as string) ?? null,
      twitterTitle: o?.twitterTitle ?? ogTitle,
      twitterDescription: o?.twitterDescription ?? ogDescription,
      twitterImage: o?.twitterImage ?? o?.ogImageUrl ?? null,
      // Always index,follow. Both the per-page override and the site-wide
      // default are normalised, so a stored noindex can never reach a page.
      robots: normalizeRobots(o?.robots ?? t?.robotsDefault) ?? 'index,follow',
      keywords: o?.keywords ?? null,
      author: o?.author ?? siteTitle,
      lang: o?.lang ?? 'en',
      // Kept in the shape for compatibility with stored records, but pinned:
      // nothing this app serves is withheld from search.
      noindex: false,
      nofollow: false,
      priority: String(o?.priority ?? t?.priorityDefault ?? '0.5'),
      changeFrequency: o?.changeFrequency ?? t?.changeFreqDefault ?? 'weekly',
    };
  }

  /** Replace {{variable}} tokens in a template string */
  interpolate(template: string, data: Record<string, string | number | null | undefined>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
      const val = data[key];
      return val != null ? String(val) : '';
    });
  }

  private fallbackTitle(ctx: MetaContext): string {
    const name = ctx.data.name ?? ctx.data.title ?? ctx.entityType;
    return `${name} | Khilona Junction`;
  }

  private fallbackDescription(ctx: MetaContext): string {
    const desc = ctx.data.description ?? ctx.data.excerpt ?? ctx.data.shortDescription;
    if (desc) return String(desc).slice(0, 160);
    const name = ctx.data.name ?? ctx.data.title ?? '';
    return `Shop ${name} at Khilona Junction — India's premium toy destination.`;
  }
}
