import { Injectable } from '@nestjs/common';
import { SeoRepository } from '../seo.repository';

export interface SitemapEntry {
  url: string;
  lastmod?: string;
  changefreq?: string;
  priority?: number;
  images?: Array<{ loc: string; title?: string; caption?: string }>;
}

@Injectable()
export class SitemapEngineService {
  constructor(private readonly repo: SeoRepository) {}

  buildXml(entries: SitemapEntry[]): string {
    const rows = entries.map((e) => {
      const imgs = e.images?.length
        ? e.images
            .map(
              (img) =>
                `    <image:image><image:loc>${this.esc(img.loc)}</image:loc>${img.title ? `<image:title>${this.esc(img.title)}</image:title>` : ''}${img.caption ? `<image:caption>${this.esc(img.caption)}</image:caption>` : ''}</image:image>`,
            )
            .join('\n')
        : '';
      return `  <url>\n    <loc>${this.esc(e.url)}</loc>${e.lastmod ? `\n    <lastmod>${e.lastmod}</lastmod>` : ''}${e.changefreq ? `\n    <changefreq>${e.changefreq}</changefreq>` : ''}${e.priority != null ? `\n    <priority>${e.priority.toFixed(1)}</priority>` : ''}${imgs ? '\n' + imgs : ''}\n  </url>`;
    });

    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${rows.join('\n')}\n</urlset>`;
  }

  buildIndexXml(sitemaps: Array<{ url: string; lastmod?: string }>): string {
    const rows = sitemaps.map(
      (s) =>
        `  <sitemap>\n    <loc>${this.esc(s.url)}</loc>${s.lastmod ? `\n    <lastmod>${s.lastmod}</lastmod>` : ''}\n  </sitemap>`,
    );
    return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</sitemapindex>`;
  }

  async processPendingQueue() {
    const pending = await this.repo.listPendingSitemapQueue();
    for (const item of pending) {
      await this.repo.markSitemapProcessed(item.id);
    }
    return pending.length;
  }

  enqueue(entityType: string, entityId: string, action = 'upsert') {
    return this.repo.enqueueSitemap(entityType, entityId, action);
  }

  private esc(str: string): string {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
