import { Injectable, NotFoundException } from '@nestjs/common';
import { CmsRepository } from '../cms.repository';

@Injectable()
export class VersionManagerService {
  constructor(private readonly repo: CmsRepository) {}

  async snapshotPage(pageId: string, actorId?: string) {
    const [page] = await this.repo.findPageById(pageId);
    if (!page) throw new NotFoundException('Page not found');

    const nextVersion = page.version + 1;
    await this.repo.createPageVersion({
      pageId,
      version: page.version,
      title: page.title,
      content: page.content,
      blocks: page.blocks ?? [],
      status: page.status,
      metaTitle: page.metaTitle,
      metaDescription: page.metaDescription,
      createdBy: actorId ?? null,
    });

    await this.repo.updatePage(pageId, { version: nextVersion } as never);
    return page.version;
  }

  listVersions(pageId: string) {
    return this.repo.listPageVersions(pageId);
  }

  async restore(pageId: string, version: number, actorId?: string) {
    const [snap] = await this.repo.findPageVersion(pageId, version);
    if (!snap) throw new NotFoundException('Version not found');

    // Snapshot current state before restore
    await this.snapshotPage(pageId, actorId);

    const [restored] = await this.repo.updatePage(pageId, {
      title: snap.title,
      content: snap.content,
      blocks: snap.blocks ?? [],
      metaTitle: snap.metaTitle,
      metaDescription: snap.metaDescription,
      status: 'draft',
      isPublished: false,
      updatedBy: actorId,
    } as never);

    return restored;
  }
}
