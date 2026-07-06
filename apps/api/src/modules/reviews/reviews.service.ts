import { Injectable, NotFoundException } from '@nestjs/common';
import { ReviewsRepository } from './reviews.repository';

@Injectable()
export class ReviewsService {
  constructor(private readonly repo: ReviewsRepository) {}

  async create(userId: string, data: { productId: string; rating: number; title?: string; comment: string }) {
    const [review] = await this.repo.create({ ...data, userId, status: 'pending' });
    return review;
  }

  listByProduct(productId: string) { return this.repo.listByProduct(productId); }
  listPending() { return this.repo.listPending(); }

  async moderate(id: string, status: 'approved' | 'rejected') {
    const [r] = await this.repo.update(id, { status });
    if (!r) throw new NotFoundException('Review not found');
    return r;
  }
}
