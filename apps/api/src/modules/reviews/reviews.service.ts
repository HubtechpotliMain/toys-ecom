import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateReviewInput, ReviewListQuery, ReviewListResponse, UpdateReviewInput } from '@repo/types';
import { ReviewsRepository } from './reviews.repository';

const EDIT_WINDOW_DAYS = 30;

@Injectable()
export class ReviewsService {
  constructor(private readonly repo: ReviewsRepository) {}

  async create(userId: string, data: CreateReviewInput) {
    const [existing] = await this.repo.findByUserProduct(userId, data.productId);
    if (existing) throw new ConflictException('You have already reviewed this product');

    const orderId = await this.repo.findEligibleOrder(userId, data.productId);
    if (!orderId) throw new ForbiddenException('Only verified purchasers can review this product');

    const [review] = await this.repo.create({
      productId: data.productId,
      userId,
      orderId,
      rating: data.rating,
      title: data.title ?? null,
      comment: data.comment,
      isVerifiedPurchase: true,
      isAnonymous: data.isAnonymous ?? false,
      status: 'pending',
    });

    if (data.imageUrls?.length) {
      await this.repo.addImages(data.imageUrls.map((url, i) => ({
        reviewId: review!.id,
        url,
        sortOrder: i,
      })));
    }

    return review;
  }

  async listByProduct(productId: string, opts: ReviewListQuery = {}, viewerUserId?: string): Promise<ReviewListResponse> {
    const page = opts.page ?? 1;
    const limit = opts.limit ?? 20;
    const offset = (page - 1) * limit;
    const { data, total } = await this.repo.listByProductPaginated(
      productId,
      limit,
      offset,
      opts.sort ?? 'newest',
      {
        rating: opts.rating,
        verified: opts.verified,
        withPhotos: opts.withPhotos,
        search: opts.search,
      },
      viewerUserId,
    );
    return {
      data,
      meta: { page, limit, total, hasMore: page * limit < total },
    };
  }

  listFeatured(limit?: number) { return this.repo.listFeatured(limit); }
  listPending() { return this.repo.listPending(); }
  listMine(userId: string) { return this.repo.listByUser(userId); }

  async moderate(id: string, status: 'approved' | 'rejected') {
    const [r] = await this.repo.update(id, { status });
    if (!r) throw new NotFoundException('Review not found');
    if (status === 'approved') await this.repo.recalculateProductAggregates(r.productId);
    return r;
  }

  async update(userId: string, id: string, data: UpdateReviewInput) {
    const [review] = await this.repo.findById(id);
    if (!review) throw new NotFoundException('Review not found');
    if (review.userId !== userId) throw new ForbiddenException('Not your review');
    const ageMs = Date.now() - review.createdAt.getTime();
    if (ageMs > EDIT_WINDOW_DAYS * 86400000) throw new BadRequestException('Edit window has expired');

    const [updated] = await this.repo.update(id, {
      rating: data.rating,
      title: data.title,
      comment: data.comment,
      status: 'pending',
    });
    if (data.imageUrls) await this.repo.replaceImages(id, data.imageUrls);
    return updated;
  }

  async delete(userId: string, id: string) {
    const [review] = await this.repo.findById(id);
    if (!review) throw new NotFoundException('Review not found');
    if (review.userId !== userId) throw new ForbiddenException('Not your review');
    await this.repo.softDelete(id);
    if (review.status === 'approved') await this.repo.recalculateProductAggregates(review.productId);
    return { message: 'Review deleted' };
  }

  async vote(userId: string, id: string, helpful: boolean) {
    const [review] = await this.repo.findById(id);
    if (!review || review.status !== 'approved') throw new NotFoundException('Review not found');
    await this.repo.upsertVote(id, userId, helpful);
    return { message: 'Vote recorded' };
  }

  async report(userId: string, id: string, reason: string) {
    const [review] = await this.repo.findById(id);
    if (!review) throw new NotFoundException('Review not found');
    await this.repo.createReport(id, userId, reason);
    return { message: 'Report submitted' };
  }
}
