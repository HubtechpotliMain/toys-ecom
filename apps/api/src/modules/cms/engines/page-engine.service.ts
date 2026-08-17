import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { slugify } from '@repo/utils';
import { CmsRepository } from '../cms.repository';
import { ComponentRegistryService } from './component-registry.service';
import { PublishingEngineService } from './publishing-engine.service';
import { VersionManagerService } from './version-manager.service';
import type { CmsPageBlock } from '../cms.constants';

@Injectable()
export class PageEngineService {
  constructor(
    private readonly repo: CmsRepository,
    private readonly registry: ComponentRegistryService,
    private readonly publishing: PublishingEngineService,
    private readonly versions: VersionManagerService,
  ) {}

  list(opts: { q?: string; pageType?: string; status?: string; limit?: number; offset?: number } = {}) {
    return this.repo.listPages(opts);
  }

  async getById(id: string) {
    const [page] = await this.repo.findPageById(id);
    if (!page) throw new NotFoundException('Page not found');
    return page;
  }

  async getPublishedBySlug(slug: string) {
    const [page] = await this.repo.findPublishedPageBySlug(slug);
    if (!page) {
      // Fallback: try policies table for legacy content
      const [policy] = await this.repo.findPolicyBySlug(slug);
      if (policy) {
        return {
          id: policy.id,
          title: policy.title,
          slug: policy.slug,
          content: policy.content,
          blocks: [{ id: 'legacy', componentKey: 'rich_text', props: { html: policy.content }, sortOrder: 0 }],
          pageType: 'policy',
          status: 'published',
          locale: 'en',
          metaTitle: policy.title,
          metaDescription: null,
          isPublished: true,
          publishedAt: policy.effectiveAt,
        };
      }
      throw new NotFoundException('Page not found');
    }
    return page;
  }

  async create(data: Record<string, unknown>, actorId?: string) {
    const title = String(data.title ?? '');
    if (!title) throw new BadRequestException('Title is required');

    const blocks = (data.blocks as CmsPageBlock[]) ?? [];
    this.assertBlocks(blocks);

    // When the caller provides an explicit slug, enforce uniqueness strictly.
    // When the slug is derived from the title (quick-create flow), auto-suffix
    // with a timestamp so repeated clicks never fail with "Slug already exists".
    let slug: string;
    if (data.slug) {
      slug = String(data.slug);
      const [existing] = await this.repo.findPageBySlug(slug);
      if (existing) throw new BadRequestException('Slug already exists');
    } else {
      const base = slugify(title);
      slug = base;
      const [existing] = await this.repo.findPageBySlug(slug);
      if (existing) {
        slug = `${base}-${Date.now()}`;
      }
    }

    const [page] = await this.repo.createPage({
      title,
      slug,
      content: String(data.content ?? ''),
      pageType: String(data.pageType ?? 'custom'),
      status: 'draft',
      locale: String(data.locale ?? 'en'),
      blocks,
      excerpt: (data.excerpt as string) ?? null,
      coverImageUrl: (data.coverImageUrl as string) ?? null,
      coverAssetId: (data.coverAssetId as string) ?? null,
      templateId: (data.templateId as string) ?? null,
      metaTitle: (data.metaTitle as string) ?? null,
      metaDescription: (data.metaDescription as string) ?? null,
      createdBy: actorId ?? null,
      updatedBy: actorId ?? null,
      isPublished: false,
    } as never);

    return page;
  }

  async update(id: string, data: Record<string, unknown>, actorId?: string) {
    const [page] = await this.repo.findPageById(id);
    if (!page) throw new NotFoundException('Page not found');

    if (data.blocks) this.assertBlocks(data.blocks as CmsPageBlock[]);

    // Snapshot before significant content changes
    if (data.content !== undefined || data.blocks !== undefined || data.title !== undefined) {
      await this.versions.snapshotPage(id, actorId);
    }

    const patch: Record<string, unknown> = { updatedBy: actorId };
    for (const key of [
      'title', 'slug', 'content', 'pageType', 'locale', 'blocks', 'excerpt',
      'coverImageUrl', 'coverAssetId', 'templateId', 'metaTitle', 'metaDescription', 'scheduledAt',
    ]) {
      if (data[key] !== undefined) patch[key] = data[key];
    }

    // Editing a published page moves it back to draft unless publishing explicitly
    if (page.status === 'published' && !data.status) {
      patch.status = 'draft';
      patch.isPublished = false;
    }

    const [updated] = await this.repo.updatePage(id, patch as never);
    return updated;
  }

  delete(id: string, actorId?: string) {
    return this.repo.softDeletePage(id, actorId);
  }

  publish(id: string, actorId?: string) {
    return this.publishing.publishPage(id, actorId).then(async (page) => {
      await this.versions.snapshotPage(id, actorId);
      return page;
    });
  }

  unpublish(id: string, actorId?: string) {
    return this.publishing.unpublishPage(id, actorId);
  }

  submitReview(id: string, actorId?: string) {
    return this.publishing.submitForReview(id, actorId);
  }

  listVersions(id: string) {
    return this.versions.listVersions(id);
  }

  restoreVersion(id: string, version: number, actorId?: string) {
    return this.versions.restore(id, version, actorId);
  }

  /** Reorder / replace entire block tree (page builder save) */
  async saveBlocks(id: string, blocks: CmsPageBlock[], actorId?: string) {
    this.assertBlocksDeep(blocks);
    const normalized = this.normalizeSortOrders(blocks);
    return this.update(id, { blocks: normalized }, actorId);
  }

  async addBlock(id: string, block: Omit<CmsPageBlock, 'sortOrder'> & { sortOrder?: number }, actorId?: string) {
    const page = await this.getById(id);
    const blocks = [...((page.blocks as CmsPageBlock[]) ?? [])];
    this.assertBlocks([{ ...block, sortOrder: block.sortOrder ?? blocks.length } as CmsPageBlock]);
    blocks.push({
      ...block,
      id: block.id || `blk_${Date.now()}`,
      sortOrder: block.sortOrder ?? blocks.length,
      visibility: block.visibility ?? { desktop: true, tablet: true, mobile: true },
    });
    return this.saveBlocks(id, blocks, actorId);
  }

  async removeBlock(id: string, blockId: string, actorId?: string) {
    const page = await this.getById(id);
    const blocks = ((page.blocks as CmsPageBlock[]) ?? []).filter((b) => b.id !== blockId);
    return this.saveBlocks(id, blocks, actorId);
  }

  /** Public + draft preview payload for admin device preview */
  async getPreview(id: string) {
    const page = await this.getById(id);
    return {
      ...page,
      preview: true,
      blocks: ((page.blocks as CmsPageBlock[]) ?? []).map((b) => ({
        ...b,
        visibility: b.visibility ?? { desktop: true, tablet: true, mobile: true },
      })),
    };
  }

  private normalizeSortOrders(blocks: CmsPageBlock[]): CmsPageBlock[] {
    return blocks.map((b, i) => ({
      ...b,
      sortOrder: i,
      children: b.children ? this.normalizeSortOrders(b.children) : undefined,
    }));
  }

  private assertBlocksDeep(blocks: CmsPageBlock[]) {
    this.assertBlocks(blocks);
    for (const b of blocks) {
      if (b.children?.length) this.assertBlocksDeep(b.children);
    }
  }

  private assertBlocks(blocks: CmsPageBlock[]) {
    const result = this.registry.validateBlocks(blocks);
    if (!result.valid) {
      throw new BadRequestException(`Unknown component keys: ${result.invalidKeys.join(', ')}`);
    }
  }
}
