import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, ilike, inArray, isNull, sql } from 'drizzle-orm';
import {
  createDatabase,
  orderItems,
  orders,
  productVariants,
  products,
  reviewImages,
  reviewReports,
  reviews,
  reviewVotes,
  users,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

export interface ReviewListFilters {
  rating?: number;
  verified?: boolean;
  withPhotos?: boolean;
  search?: string;
}

@Injectable()
export class ReviewsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  create(d: typeof reviews.$inferInsert) { return this.db.insert(reviews).values(d).returning(); }
  findById(id: string) { return this.db.select().from(reviews).where(and(eq(reviews.id, id), isNull(reviews.deletedAt))).limit(1); }
  findByUserProduct(userId: string, productId: string) {
    return this.db.select().from(reviews).where(and(eq(reviews.userId, userId), eq(reviews.productId, productId), isNull(reviews.deletedAt))).limit(1);
  }

  async findEligibleOrder(userId: string, productId: string) {
    const rows = await this.db
      .select({ orderId: orders.id })
      .from(orders)
      .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
      .innerJoin(productVariants, eq(orderItems.variantId, productVariants.id))
      .where(and(
        eq(orders.userId, userId),
        eq(productVariants.productId, productId),
        inArray(orders.status, ['delivered', 'confirmed', 'shipped']),
      ))
      .limit(1);
    return rows[0]?.orderId ?? null;
  }

  async listByProductPaginated(
    productId: string,
    limit: number,
    offset: number,
    sort: 'newest' | 'oldest' | 'helpful' | 'rating_desc' | 'rating_asc' = 'newest',
    filters: ReviewListFilters = {},
    viewerUserId?: string,
  ) {
    const conditions = [eq(reviews.productId, productId), eq(reviews.status, 'approved'), isNull(reviews.deletedAt)];
    if (filters.rating) conditions.push(eq(reviews.rating, filters.rating));
    if (filters.verified) conditions.push(eq(reviews.isVerifiedPurchase, true));
    if (filters.search) conditions.push(ilike(reviews.comment, `%${filters.search}%`));

    const helpfulSub = this.db
      .select({
        reviewId: reviewVotes.reviewId,
        helpfulCount: sql<number>`count(*) filter (where ${reviewVotes.isHelpful} = true)::int`.as('helpful_count'),
      })
      .from(reviewVotes)
      .groupBy(reviewVotes.reviewId)
      .as('hv');

    let orderBy;
    if (sort === 'rating_desc') orderBy = desc(reviews.rating);
    else if (sort === 'rating_asc') orderBy = asc(reviews.rating);
    else if (sort === 'oldest') orderBy = asc(reviews.createdAt);
    else if (sort === 'helpful') orderBy = desc(sql`coalesce(${helpfulSub.helpfulCount}, 0)`);
    else orderBy = desc(reviews.createdAt);

    const rows = await this.db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        title: reviews.title,
        comment: reviews.comment,
        isVerifiedPurchase: reviews.isVerifiedPurchase,
        isAnonymous: reviews.isAnonymous,
        createdAt: reviews.createdAt,
        authorFirst: users.firstName,
        helpfulCount: sql<number>`coalesce(${helpfulSub.helpfulCount}, 0)::int`,
      })
      .from(reviews)
      .leftJoin(users, eq(reviews.userId, users.id))
      .leftJoin(helpfulSub, eq(reviews.id, helpfulSub.reviewId))
      .where(and(...conditions))
      .orderBy(orderBy)
      .limit(limit)
      .offset(offset);

    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(reviews)
      .where(and(...conditions));

    const reviewIds = rows.map((r) => r.id);
    const imageRows = reviewIds.length
      ? await this.db.select().from(reviewImages).where(inArray(reviewImages.reviewId, reviewIds)).orderBy(asc(reviewImages.sortOrder))
      : [];
    const imageMap = new Map<string, string[]>();
    for (const img of imageRows) {
      const list = imageMap.get(img.reviewId) ?? [];
      list.push(img.url);
      imageMap.set(img.reviewId, list);
    }

    let userVotes = new Map<string, boolean>();
    if (viewerUserId && reviewIds.length) {
      const votes = await this.db
        .select()
        .from(reviewVotes)
        .where(and(inArray(reviewVotes.reviewId, reviewIds), eq(reviewVotes.userId, viewerUserId)));
      userVotes = new Map(votes.map((v) => [v.reviewId, v.isHelpful]));
    }

    let data = rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      isVerifiedPurchase: r.isVerifiedPurchase,
      isAnonymous: r.isAnonymous,
      createdAt: r.createdAt?.toISOString() ?? new Date().toISOString(),
      authorName: r.isAnonymous ? null : r.authorFirst,
      images: imageMap.get(r.id) ?? [],
      helpfulCount: r.helpfulCount ?? 0,
      userVote: userVotes.has(r.id) ? userVotes.get(r.id)! : null,
    }));

    if (filters.withPhotos) {
      data = data.filter((d) => d.images.length > 0);
    }

    return { data, total: countRow?.count ?? 0 };
  }

  listPending() {
    return this.db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        title: reviews.title,
        comment: reviews.comment,
        status: reviews.status,
        createdAt: reviews.createdAt,
        productName: products.name,
        customerName: users.firstName,
      })
      .from(reviews)
      .innerJoin(products, eq(reviews.productId, products.id))
      .innerJoin(users, eq(reviews.userId, users.id))
      .where(and(eq(reviews.status, 'pending'), isNull(reviews.deletedAt)))
      .orderBy(desc(reviews.createdAt));
  }

  listByUser(userId: string) {
    return this.db
      .select({
        id: reviews.id,
        productId: reviews.productId,
        productName: products.name,
        rating: reviews.rating,
        title: reviews.title,
        comment: reviews.comment,
        status: reviews.status,
        createdAt: reviews.createdAt,
      })
      .from(reviews)
      .innerJoin(products, eq(reviews.productId, products.id))
      .where(and(eq(reviews.userId, userId), isNull(reviews.deletedAt)))
      .orderBy(desc(reviews.createdAt));
  }

  listFeatured(limit = 6) {
    return this.db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        title: reviews.title,
        comment: reviews.comment,
        createdAt: reviews.createdAt,
        authorName: users.firstName,
        productName: products.name,
        productSlug: products.slug,
      })
      .from(reviews)
      .innerJoin(users, eq(reviews.userId, users.id))
      .innerJoin(products, eq(reviews.productId, products.id))
      .where(and(eq(reviews.status, 'approved'), isNull(reviews.deletedAt)))
      .orderBy(desc(reviews.createdAt))
      .limit(limit);
  }

  update(id: string, d: Partial<typeof reviews.$inferInsert>) {
    return this.db.update(reviews).set({ ...d, updatedAt: new Date() }).where(eq(reviews.id, id)).returning();
  }

  softDelete(id: string) {
    return this.db.update(reviews).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(reviews.id, id)).returning();
  }

  addImages(items: (typeof reviewImages.$inferInsert)[]) { return this.db.insert(reviewImages).values(items); }

  replaceImages(reviewId: string, urls: string[]) {
    return this.db.transaction(async (tx) => {
      await tx.delete(reviewImages).where(eq(reviewImages.reviewId, reviewId));
      if (urls.length) {
        await tx.insert(reviewImages).values(urls.map((url, i) => ({ reviewId, url, sortOrder: i })));
      }
    });
  }

  async upsertVote(reviewId: string, userId: string, helpful: boolean) {
    const existing = await this.db
      .select()
      .from(reviewVotes)
      .where(and(eq(reviewVotes.reviewId, reviewId), eq(reviewVotes.userId, userId)))
      .limit(1);
    if (existing[0]) {
      return this.db
        .update(reviewVotes)
        .set({ isHelpful: helpful, updatedAt: new Date() })
        .where(eq(reviewVotes.id, existing[0].id));
    }
    return this.db.insert(reviewVotes).values({ reviewId, userId, isHelpful: helpful });
  }

  createReport(reviewId: string, userId: string, reason: string) {
    return this.db.insert(reviewReports).values({ reviewId, userId, reason }).returning();
  }

  async recalculateProductAggregates(productId: string) {
    const [agg] = await this.db
      .select({
        avg: sql<string>`coalesce(avg(${reviews.rating})::numeric(3,2), 0)`,
        count: sql<number>`count(*)::int`,
      })
      .from(reviews)
      .where(and(eq(reviews.productId, productId), eq(reviews.status, 'approved'), isNull(reviews.deletedAt)));
    await this.db
      .update(products)
      .set({
        averageRating: agg?.avg ?? '0',
        reviewCount: agg?.count ?? 0,
        updatedAt: new Date(),
      })
      .where(eq(products.id, productId));
  }
}
