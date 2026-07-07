import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { createDatabase, redirects, seoMetadata } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class SeoRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByPath(path: string) { return this.db.select().from(seoMetadata).where(eq(seoMetadata.path, path)).limit(1); }
  findByEntity(type: string, id: string) { return this.db.select().from(seoMetadata).where(eq(seoMetadata.entityType, type)).limit(1); }
  upsert(d: typeof seoMetadata.$inferInsert) { return this.db.insert(seoMetadata).values(d).onConflictDoUpdate({ target: seoMetadata.path, set: { ...d, updatedAt: new Date() } }).returning(); }
  listRedirects() { return this.db.select().from(redirects).where(eq(redirects.isActive, true)); }
  findRedirect(from: string) { return this.db.select().from(redirects).where(eq(redirects.fromPath, from)).limit(1); }
  createRedirect(d: typeof redirects.$inferInsert) { return this.db.insert(redirects).values(d).returning(); }
  updateRedirect(id: string, d: Partial<typeof redirects.$inferInsert>) { return this.db.update(redirects).set({ ...d, updatedAt: new Date() }).where(eq(redirects.id, id)).returning(); }
}
