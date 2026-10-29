import { BadRequestException, Injectable } from '@nestjs/common';
import { AiContentService } from './services/ai-content.service';
import { ProductAiService, type ProductContentField } from './services/product-ai.service';
import { SeoAiService, type SeoMetaField } from './services/seo-ai.service';
import { MarketingAiService } from './services/marketing-ai.service';
import { TranslationAiService } from './services/translation-ai.service';
import { ImageAiService } from './services/image-ai.service';

type LegacyGenerateInput =
  | { entityType: 'product'; entityId: string; fields: Array<'meta_title' | 'meta_description'> }
  | { entityType: 'product'; entityId: string; fields: ProductContentField[] }
  | {
      entityType: 'product_image';
      entityId: string;
      fields: Array<'alt_text'>;
      context?: { productName?: string; productSlug?: string };
    };

@Injectable()
export class AiService {
  constructor(
    private readonly product: ProductAiService,
    private readonly seo: SeoAiService,
    private readonly image: ImageAiService,
    private readonly content: AiContentService,
  ) {}

  async generateSeo(input: LegacyGenerateInput, adminUserId: string) {
    if (input.entityType === 'product') {
      const metaFields = (input.fields as string[]).filter((f): f is SeoMetaField =>
        f === 'meta_title' || f === 'meta_description',
      );
      if (metaFields.length) {
        return this.seo.generateProductMeta(input.entityId, metaFields, adminUserId);
      }

      const contentFields = (input.fields as string[]).filter((f): f is ProductContentField =>
        ['name', 'short_description', 'description', 'product_tags'].includes(f),
      );
      if (contentFields.length) {
        return this.product.generateContent(input.entityId, contentFields, adminUserId);
      }
    }

    if (input.entityType === 'product_image') {
      return this.image.generateProductAlt(
        {
          imageId: input.entityId,
          productName: input.context?.productName,
          productSlug: input.context?.productSlug,
        },
        adminUserId,
      );
    }

    throw new BadRequestException('Unsupported entityType');
  }

  listPending(limit = 50) {
    return this.content.listPending(limit);
  }

  approve(id: string, adminUserId: string) {
    return this.content.approve(id, adminUserId);
  }

  reject(id: string, adminUserId?: string) {
    return this.content.reject(id, adminUserId);
  }
}
