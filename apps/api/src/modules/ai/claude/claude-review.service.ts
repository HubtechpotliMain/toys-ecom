import { Injectable, Logger } from '@nestjs/common';
import type { ProductView } from '@repo/types';
import { ProductViewAssembler } from '../../pim/product-view.assembler';
import { ClaudeRepository } from './claude.repository';
import { buildContentPackFacts } from './content-pack.task';
import { draftProvider } from './draft-provider';
import { validateCopy, type ClaimIssue } from './claims.validator';

/** Plain-text form of a draft, for the fact checker. JSON lists are flattened. */
function draftText(contentType: string, content: string): string {
  if (contentType === 'key_features' || contentType === 'faqs') {
    try {
      const items = JSON.parse(content) as Array<Record<string, string>>;
      return items.map((i) => Object.values(i).join(' ')).join('\n');
    } catch {
      return content;
    }
  }
  return content;
}

function liveValue(view: ProductView, contentType: string): unknown {
  const section = (name: string) => view.content?.find((c) => c.section === name && c.locale === 'en')?.items ?? null;
  switch (contentType) {
    case 'meta_title':
      return view.seo?.metaTitle ?? null;
    case 'meta_description':
      return view.seo?.metaDescription ?? null;
    case 'focus_keyword':
      return view.seo?.focusKeyword ?? null;
    case 'short_description':
      return view.general.shortDescription ?? null;
    case 'description':
      return view.general.description ?? null;
    case 'key_features':
      return section('key_features');
    case 'faqs':
      return section('faqs');
    default:
      return null;
  }
}

/**
 * Builds the review queue for content-pack drafts. Fact-check flags are
 * recomputed from the product's current facts every time, so fixing a
 * product's data (say, adding its age range) clears a flag without
 * regenerating anything.
 */
@Injectable()
export class ClaudeReviewService {
  private readonly logger = new Logger(ClaudeReviewService.name);

  constructor(
    private readonly repo: ClaudeRepository,
    private readonly assembler: ProductViewAssembler,
  ) {}

  async queue(limit: number, offset: number) {
    const products = await this.repo.productsWithDrafts(limit, offset);
    const drafts = await this.repo.listDraftsForProducts(products.map((p) => p.productId));
    const providers = await this.repo.draftProviders(drafts.map((d) => d.id));
    const items = [];
    for (const p of products) {
      let view: ProductView;
      try {
        view = await this.assembler.assemble(p.productId, { includeCost: false });
      } catch (err) {
        this.logger.warn(`Review queue: product ${p.productId} could not be read (${String(err)})`);
        continue;
      }
      const facts = buildContentPackFacts(view);
      const fields = drafts
        .filter((d) => d.entityId === p.productId && (d.promptVersion ?? '').startsWith('content_pack.'))
        .map((d) => {
          const issues: ClaimIssue[] =
            d.contentType === 'missing_facts' ? [] : validateCopy(draftText(d.contentType, d.content), facts);
          return {
            draftId: d.id,
            contentType: d.contentType,
            draft: d.content,
            live: liveValue(view, d.contentType),
            model: d.model,
            provider: draftProvider(providers, d.id, d.model),
            promptVersion: d.promptVersion,
            createdAt: d.createdAt,
            issues,
          };
        });
      items.push({
        productId: p.productId,
        name: view.general.name,
        slug: view.slug,
        status: view.status,
        category: view.general.category?.name ?? null,
        fields,
        flagCount: fields.reduce((n, f) => n + f.issues.length, 0),
      });
    }
    return { items, limit, offset };
  }
}
