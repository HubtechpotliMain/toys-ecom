import { Injectable, ConflictException } from '@nestjs/common';
import { SeoRepository } from '../seo.repository';

const RESERVED_WORDS = new Set([
  'admin', 'api', 'auth', 'login', 'register', 'logout', 'account',
  'checkout', 'cart', 'orders', 'wishlist', 'search', 'sitemap', 'robots',
  'health', 'dashboard', 'settings', 'profile', 'security', 'about',
  'contact', 'faq', 'terms', 'privacy', 'refund', 'shipping-policy',
  'blog', 'explore', 'categories', 'brands', 'collections', 'products',
  'compare', 'returns', 'callback', 'verify-email', 'forgot-password',
  'reset-password',
]);

@Injectable()
export class SlugManagerService {
  constructor(private readonly repo: SeoRepository) {}

  /** Generate a URL-safe slug from a string */
  generate(input: string): string {
    return input
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 200);
  }

  /** Validate a slug is not reserved and follows format rules */
  validate(slug: string): { valid: boolean; reason?: string } {
    if (!slug || slug.length < 2) return { valid: false, reason: 'Slug too short' };
    if (slug.length > 200) return { valid: false, reason: 'Slug too long (max 200)' };
    if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(slug)) return { valid: false, reason: 'Invalid slug format' };
    if (RESERVED_WORDS.has(slug)) return { valid: false, reason: `"${slug}" is a reserved word` };
    return { valid: true };
  }

  /** When an entity slug changes, record history and create a redirect */
  async onSlugChange(opts: {
    entityType: string;
    entityId: string;
    oldSlug: string;
    newSlug: string;
    pathPrefix: string;
  }) {
    const { entityType, entityId, oldSlug, newSlug, pathPrefix } = opts;
    const oldPath = `${pathPrefix}/${oldSlug}`;
    const newPath = `${pathPrefix}/${newSlug}`;

    await this.repo.insertSlugHistory({
      entityType,
      entityId,
      slug: oldSlug,
      redirectedTo: newPath,
    });

    const existing = await this.repo.findRedirect(oldPath);
    if (!existing.length) {
      await this.repo.createRedirect({
        fromPath: oldPath,
        toPath: newPath,
        statusCode: 301,
        isActive: true,
        notes: `Auto-generated from slug change: ${entityType}/${entityId}`,
      });
    } else {
      const row = existing[0];
      if (row) await this.repo.updateRedirect(row.id, { toPath: newPath, isActive: true });
    }
  }

  /** Make a slug unique by appending a number if it already exists */
  makeUnique(base: string, existingSlugs: string[]): string {
    if (!existingSlugs.includes(base)) return base;
    let counter = 2;
    while (existingSlugs.includes(`${base}-${counter}`)) counter++;
    return `${base}-${counter}`;
  }

  isReserved(slug: string): boolean {
    return RESERVED_WORDS.has(slug);
  }
}
