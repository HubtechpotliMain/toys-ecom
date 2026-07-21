import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { CmsRepository } from '../cms.repository';
import { PersonalizationEngineService, type PersonalizationContext } from './personalization-engine.service';
import type { CmsPageBlock } from '../cms.constants';

@Injectable()
export class PreviewTokenService {
  constructor(
    private readonly repo: CmsRepository,
    private readonly personalization: PersonalizationEngineService,
  ) {}

  async create(pageId: string, opts: { locale?: string; hours?: number; maxViews?: number; actorId?: string } = {}) {
    const [page] = await this.repo.findPageById(pageId);
    if (!page) throw new NotFoundException('Page not found');

    const hours = opts.hours ?? 48;
    const token = randomBytes(24).toString('hex');
    const [row] = await this.repo.createPreviewToken({
      token,
      pageId,
      locale: opts.locale ?? page.locale ?? 'en',
      expiresAt: new Date(Date.now() + hours * 3600_000),
      createdBy: opts.actorId ?? null,
      maxViews: opts.maxViews ?? null,
    } as never);

    return {
      ...row,
      previewPath: `/preview/${token}`,
    };
  }

  list(pageId: string) {
    return this.repo.listPreviewTokens(pageId);
  }

  async resolve(token: string, ctx: PersonalizationContext = {}) {
    const [row] = await this.repo.findPreviewToken(token);
    if (!row) throw new NotFoundException('Invalid preview token');
    if (row.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('Preview token expired');
    }
    if (row.maxViews != null && row.viewCount >= row.maxViews) {
      throw new BadRequestException('Preview token view limit reached');
    }

    await this.repo.incrementPreviewViews(row.id);
    const [page] = await this.repo.findPageById(row.pageId);
    if (!page) throw new NotFoundException('Page not found');

    const blocks = this.personalization.filterBlocks(
      (page.blocks as CmsPageBlock[]) ?? [],
      ctx,
    );

    return {
      ...page,
      blocks,
      preview: true,
      previewToken: token,
      locale: row.locale ?? page.locale,
    };
  }
}
