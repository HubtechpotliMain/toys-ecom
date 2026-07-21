import { Injectable, NotFoundException } from '@nestjs/common';
import { slugify } from '@repo/utils';
import { CmsRepository } from '../cms.repository';
import { PageEngineService } from './page-engine.service';
import type { CmsPageBlock } from '../cms.constants';

@Injectable()
export class TemplateEngineService {
  constructor(
    private readonly repo: CmsRepository,
    private readonly pages: PageEngineService,
  ) {}

  list(pageType?: string) {
    return this.repo.listTemplates().then((rows) =>
      pageType ? rows.filter((t) => t.pageType === pageType) : rows,
    );
  }

  async getById(id: string) {
    const [tpl] = await this.repo.findTemplateById(id);
    if (!tpl) throw new NotFoundException('Template not found');
    return tpl;
  }

  async createTemplate(data: Record<string, unknown>) {
    const name = String(data.name ?? '');
    const [row] = await this.repo.createTemplate({
      name,
      slug: String(data.slug ?? slugify(name)),
      description: (data.description as string) ?? null,
      pageType: String(data.pageType ?? 'landing'),
      blocks: (data.blocks as CmsPageBlock[]) ?? [],
      isActive: data.isActive !== false,
    } as never);
    return row;
  }

  /** Create a new page from a template (landing / campaign / homepage) */
  async createPageFromTemplate(
    templateId: string,
    overrides: { title?: string; slug?: string; locale?: string } = {},
    actorId?: string,
  ) {
    const tpl = await this.getById(templateId);
    const title = overrides.title ?? `${tpl.name} page`;
    return this.pages.create(
      {
        title,
        slug: overrides.slug ?? slugify(title),
        pageType: tpl.pageType,
        locale: overrides.locale ?? 'en',
        templateId: tpl.id,
        content: '',
        blocks: (tpl.blocks as CmsPageBlock[]) ?? [],
      },
      actorId,
    );
  }
}
