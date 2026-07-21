import { Injectable, NotFoundException } from '@nestjs/common';
import { AiRepository } from '../ai.repository';

@Injectable()
export class AiContentService {
  constructor(private readonly repo: AiRepository) {}

  listPending(limit = 50) {
    return this.repo.listPending(limit);
  }

  async approve(id: string, adminUserId: string) {
    const [row] = await this.repo.approveGeneratedContent(id, adminUserId);
    if (!row) throw new NotFoundException('Draft not found');

    if (row.entityType === 'product') {
      if (row.contentType === 'meta_title') {
        await this.repo.updateProductSeo(row.entityId, { metaTitle: row.content });
      } else if (row.contentType === 'meta_description') {
        await this.repo.updateProductSeo(row.entityId, { metaDescription: row.content });
      } else if (row.contentType === 'name') {
        await this.repo.updateProductContent(row.entityId, { name: row.content });
      } else if (row.contentType === 'short_description') {
        await this.repo.updateProductContent(row.entityId, { shortDescription: row.content });
      } else if (row.contentType === 'description') {
        await this.repo.updateProductContent(row.entityId, { description: row.content });
      } else if (row.contentType === 'product_tags') {
        await this.repo.replaceProductTags(row.entityId, row.content);
      } else if (row.contentType === 'translation') {
        // Applied by TranslationAiService on approve hook — stored as JSON in content
      }
    } else if (row.entityType === 'product_image' && row.contentType === 'alt_text') {
      await this.repo.updateProductImageAlt(row.entityId, row.content);
    }

    return row;
  }

  async reject(id: string) {
    const [row] = await this.repo.rejectGeneratedContent(id);
    if (!row) throw new NotFoundException('Draft not found');
    return row;
  }

  createDraft(input: Parameters<AiRepository['createGeneratedContent']>[0]) {
    return this.repo.createGeneratedContent(input);
  }
}
