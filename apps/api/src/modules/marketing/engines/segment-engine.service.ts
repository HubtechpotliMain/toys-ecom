import { Injectable } from '@nestjs/common';
import { MarketingRepository } from '../marketing.repository';

@Injectable()
export class SegmentEngineService {
  constructor(private readonly repo: MarketingRepository) {}

  listActive() {
    return this.repo.listSegments();
  }

  async getBySlug(slug: string) {
    return this.repo.findSegmentBySlug(slug);
  }

  async addUserToSegmentBySlug(userId: string, slug: string) {
    const segment = await this.repo.findSegmentBySlug(slug);
    if (!segment) return null;
    await this.repo.addSegmentMember(segment.id, userId);
    return segment;
  }

  async createSegment(data: {
    name: string;
    slug: string;
    description?: string;
    segmentType?: string;
  }, adminUserId?: string) {
    const [row] = await this.repo.createSegment({
      name: data.name,
      slug: data.slug,
      description: data.description ?? null,
      segmentType: data.segmentType ?? 'dynamic',
      createdBy: adminUserId,
      updatedBy: adminUserId,
    } as never);
    return row;
  }

  async computeMemberCount(segmentId: string) {
    const count = await this.repo.countSegmentMembers(segmentId);
    await this.repo.updateSegment(segmentId, {
      memberCount: count,
      lastComputedAt: new Date(),
    } as never);
    return count;
  }
}
