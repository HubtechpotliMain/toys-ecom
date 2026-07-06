import { Injectable, NotFoundException } from '@nestjs/common';
import { SeoRepository } from './seo.repository';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL } from '../../common/constants';

@Injectable()
export class SeoService {
  constructor(private readonly repo: SeoRepository, private readonly redis: RedisService) {}

  async getMetadata(path: string) {
    const cached = await this.redis.getJson(`seo:${path}`);
    if (cached) return cached;
    const [meta] = await this.repo.findByPath(path);
    if (meta) await this.redis.setJson(`seo:${path}`, meta, CACHE_TTL.LONG);
    return meta ?? null;
  }

  upsertMetadata(data: Record<string, unknown>) {
    return this.repo.upsert(data as never);
  }

  async resolveRedirect(fromPath: string) {
    const [r] = await this.repo.findRedirect(fromPath);
    return r ?? null;
  }

  listRedirects() { return this.repo.listRedirects(); }
  createRedirect(data: Record<string, unknown>) { return this.repo.createRedirect(data as never); }
  updateRedirect(id: string, data: Record<string, unknown>) { return this.repo.updateRedirect(id, data as never); }
}
