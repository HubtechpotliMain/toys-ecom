import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { createDatabase } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';

export const SEO_ENTITY_TYPES = ['product', 'category', 'brand', 'collection', 'blog', 'page'] as const;
export type SeoEntityType = (typeof SEO_ENTITY_TYPES)[number];

export interface SeoEntityHit {
  id: string;
  type: SeoEntityType;
  name: string;
  slug: string;
  /** Storefront path, so staff can see which page this is. */
  path: string;
  live: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
}

type Row = Record<string, unknown>;

/** Storefront path for an entity. */
export function entityPath(type: SeoEntityType, slug: string): string {
  const s = slug.toLowerCase();
  switch (type) {
    case 'product':
      return `/products/${s}`;
    case 'category':
      return `/categories/${s}`;
    case 'brand':
      return `/brands/${s}`;
    case 'collection':
      return `/collections/${s}`;
    case 'blog':
      return `/blog/${s}`;
    case 'page':
      return `/pages/${s}`;
  }
}

/** Escapes LIKE wildcards so a typed "%" or "_" is matched literally. */
export function likePattern(q: string): string {
  return `%${q.trim().toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/**
 * Finds a product, category, brand, collection, blog post or CMS page by
 * name, so the SEO tools never ask staff for a database id.
 */
@Injectable()
export class SeoEntitySearchService {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  async search(type: string, q: string | undefined, limit = 12): Promise<SeoEntityHit[]> {
    if (!SEO_ENTITY_TYPES.includes(type as SeoEntityType)) {
      throw new BadRequestException(`type must be one of: ${SEO_ENTITY_TYPES.join(', ')}`);
    }
    const t = type as SeoEntityType;
    const take = Math.min(Math.max(Number(limit) || 12, 1), 30);
    const term = (q ?? '').trim().slice(0, 80);
    const pattern = likePattern(term);
    // With nothing typed, show the most recently changed entries.
    const match = (name: ReturnType<typeof sql>, slug: ReturnType<typeof sql>) =>
      term ? sql`AND (LOWER(${name}) LIKE ${pattern} OR LOWER(${slug}) LIKE ${pattern})` : sql``;

    const queries: Record<SeoEntityType, ReturnType<typeof sql>> = {
      product: sql`
        SELECT p.id, p.name, p.slug, (p.status = 'published') AS live,
               COALESCE(NULLIF(TRIM(ps.meta_title), ''), p.meta_title) AS meta_title,
               COALESCE(NULLIF(TRIM(ps.meta_description), ''), p.meta_description) AS meta_description
        FROM products p LEFT JOIN product_seo ps ON ps.product_id = p.id
        WHERE p.deleted_at IS NULL ${match(sql`p.name`, sql`p.slug`)}
        ORDER BY (p.status = 'published') DESC, p.updated_at DESC LIMIT ${take}`,
      category: sql`
        SELECT id, name, slug, is_active AS live, meta_title, meta_description
        FROM categories WHERE deleted_at IS NULL ${match(sql`name`, sql`slug`)}
        ORDER BY is_active DESC, name LIMIT ${take}`,
      brand: sql`
        SELECT id, name, slug, is_active AS live, meta_title, meta_description
        FROM brands WHERE deleted_at IS NULL ${match(sql`name`, sql`slug`)}
        ORDER BY is_active DESC, name LIMIT ${take}`,
      collection: sql`
        SELECT id, name, slug, is_active AS live, NULL AS meta_title, description AS meta_description
        FROM collections WHERE deleted_at IS NULL ${match(sql`name`, sql`slug`)}
        ORDER BY is_active DESC, name LIMIT ${take}`,
      blog: sql`
        SELECT id, title AS name, slug, is_published AS live, meta_title, meta_description
        FROM blogs WHERE true ${match(sql`title`, sql`slug`)}
        ORDER BY is_published DESC, published_at DESC NULLS LAST LIMIT ${take}`,
      page: sql`
        SELECT id, title AS name, slug, is_published AS live, meta_title, meta_description
        FROM pages WHERE true ${match(sql`title`, sql`slug`)}
        ORDER BY is_published DESC, title LIMIT ${take}`,
    };

    const res = (await this.drizzle.db.execute(queries[t])) as unknown as Row[];
    const rows = Array.isArray(res) ? res : [];
    const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    return rows.map((r) => ({
      id: String(r.id),
      type: t,
      name: String(r.name ?? ''),
      slug: String(r.slug ?? ''),
      path: entityPath(t, String(r.slug ?? '')),
      live: r.live === true || r.live === 't' || r.live === 'true',
      metaTitle: text(r.meta_title),
      metaDescription: text(r.meta_description),
    }));
  }
}
