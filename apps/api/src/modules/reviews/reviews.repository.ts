import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { createDatabase, reviewImages, reviews } from '@repo/db';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class ReviewsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  create(d: typeof reviews.$inferInsert) { return this.db.insert(reviews).values(d).returning(); }
  findById(id: string) { return this.db.select().from(reviews).where(and(eq(reviews.id, id), isNull(reviews.deletedAt))).limit(1); }
  listByProduct(productId: string, status = 'approved') { return this.db.select().from(reviews).where(and(eq(reviews.productId, productId), eq(reviews.status, status), isNull(reviews.deletedAt))).orderBy(desc(reviews.createdAt)); }
  listPending() { return this.db.select().from(reviews).where(and(eq(reviews.status, 'pending'), isNull(reviews.deletedAt))); }
  update(id: string, d: Partial<typeof reviews.$inferInsert>) { return this.db.update(reviews).set({ ...d, updatedAt: new Date() }).where(eq(reviews.id, id)).returning(); }
  addImages(items: (typeof reviewImages.$inferInsert)[]) { return this.db.insert(reviewImages).values(items); }
}
