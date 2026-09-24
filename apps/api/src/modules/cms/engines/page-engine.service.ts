import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { CmsRepository } from '../cms.repository';
import { allocateSlug, normalizeSlug, withSlugConflict } from '../cms-slug.util';
import { ComponentRegistryService } from './component-registry.service';
import { PublishingEngineService } from './publishing-engine.service';
import { VersionManagerService } from './version-manager.service';
import type { CmsPageBlock } from '../cms.constants';

@Injectable()
export class PageEngineService {
  private readonly logger = new Logger(PageEngineService.name);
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
    // Serve the published snapshot, never the working draft. Legacy rows
    // published before the snapshot columns existed fall back to the live
    // fields so nothing 404s during rollout.
    return {
      ...page,
      title: page.publishedTitle ?? page.title,
      content: page.publishedContent ?? page.content,
      blocks: page.publishedBlocks ?? page.blocks,
      excerpt: page.publishedExcerpt ?? page.excerpt,
      coverImageUrl: page.publishedCoverImageUrl ?? page.coverImageUrl,
      metaTitle: page.publishedMetaTitle ?? page.metaTitle,
      metaDescription: page.publishedMetaDescription ?? page.metaDescription,
    };
  }

  async create(data: Record<string, unknown>, actorId?: string) {
    const title = String(data.title ?? '');
    if (!title) throw new BadRequestException('Title is required');

    const blocks = (data.blocks as CmsPageBlock[]) ?? [];
    this.assertBlocks(blocks);

    // An explicit slug is the author's decision — a collision is a real 409 they
    // must resolve. A derived slug is ours to disambiguate, so it takes the next
    // free `-2`/`-3` suffix. This replaces the old `${base}-${Date.now()}`
    // fallback, which dodged collisions at the cost of permanently unreadable
    // URLs like `new-page-1786936473154`.
    const isTaken = async (candidate: string) => {
      const [existing] = await this.repo.findPageBySlug(candidate);
      return Boolean(existing);
    };

    let slug: string;
    if (data.slug) {
      slug = normalizeSlug(String(data.slug));
      if (await isTaken(slug)) {
        throw new ConflictException('That URL slug is already in use. Choose a different one.');
      }
    } else {
      slug = await allocateSlug(title, isTaken, { fallback: 'page' });
    }

    // The check-then-insert above is inherently racy; the partial unique index
    // is the real guarantee, so translate its violation into a 409 too.
    const [page] = await withSlugConflict(() => this.repo.createPage({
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
    } as never));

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
      'title', 'pageType', 'locale', 'blocks', 'excerpt',
      'coverImageUrl', 'coverAssetId', 'templateId', 'metaTitle', 'metaDescription', 'scheduledAt',
    ]) {
      if (data[key] !== undefined) patch[key] = data[key];
    }
    if (data.content !== undefined) patch.content = data.content;

    // A slug change is a URL change — validate it like a create rather than
    // letting it through raw and hitting the unique index as a 500.
    if (data.slug !== undefined && data.slug !== null) {
      const nextSlug = normalizeSlug(String(data.slug));
      if (nextSlug !== page.slug) {
        const [clash] = await this.repo.findPageBySlug(nextSlug);
        if (clash && clash.id !== id) {
          throw new ConflictException('That URL slug is already in use. Choose a different one.');
        }
        patch.slug = nextSlug;
      }
    }

    // Editing NO LONGER unpublishes. The draft columns being written here are
    // separate from the published snapshot the storefront reads, so a live page
    // stays live while it is being edited; we only record that the draft has
    // moved ahead of what is published.
    if (page.isPublished) {
      patch.hasUnpublishedChanges = true;
    }

    const [updated] = await withSlugConflict(() => this.repo.updatePage(id, patch as never));
    return updated;
  }

  delete(id: string, actorId?: string) {
    return this.repo.softDeletePage(id, actorId);
  }

  publish(id: string, actorId?: string) {
    return this.publishing.publishPage(id, actorId).then(async (page) => {
      try {
        await this.versions.snapshotPage(id, actorId);
      } catch (err) {
        // Version snapshot is best-effort: the page is already published in
        // the DB. If the snapshot fails (e.g. page_versions table missing on
        // a stale environment), log and return the published page anyway.
        this.logger.warn(
          `Version snapshot failed for page ${id} after publish; page is still published. Error: ${err instanceof Error ? err.message : err}`,
        );
      }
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
