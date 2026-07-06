import { Injectable, NotFoundException } from '@nestjs/common';
import { slugify } from '@repo/utils';
import { CmsRepository } from './cms.repository';

@Injectable()
export class CmsService {
  constructor(private readonly repo: CmsRepository) {}

  getHomepage() {
    return Promise.all([this.repo.listBanners(), this.repo.listHero(), this.repo.listHomepage()]);
  }

  async getHomepageData() {
    const [banners, hero, sections] = await this.getHomepage();
    return { banners, hero, sections };
  }

  listBlogs() { return this.repo.listBlogs(); }
  async getBlog(slug: string) {
    const [b] = await this.repo.findBlog(slug);
    if (!b) throw new NotFoundException('Blog not found');
    return b;
  }
  async createBlog(data: Record<string, unknown>) {
    const slug = (data.slug as string) || slugify(data.title as string);
    const [b] = await this.repo.createBlog({ ...data, slug, publishedAt: data.isPublished ? new Date() : null } as never);
    return b;
  }
  async updateBlog(id: string, data: Record<string, unknown>) {
    const [b] = await this.repo.updateBlog(id, { ...data, publishedAt: data.isPublished ? new Date() : undefined } as never);
    if (!b) throw new NotFoundException('Blog not found');
    return b;
  }

  listFaqs() { return this.repo.listFaqs(); }
  createBanner(d: Record<string, unknown>) { return this.repo.createBanner(d as never); }
  updateBanner(id: string, d: Record<string, unknown>) { return this.repo.updateBanner(id, d as never); }
  createHero(d: Record<string, unknown>) { return this.repo.createHero(d as never); }
  createFaq(d: Record<string, unknown>) { return this.repo.createFaq(d as never); }
  submitContact(d: Record<string, unknown>) { return this.repo.createContact(d as never); }
  listContacts() { return this.repo.listContacts(); }
}
