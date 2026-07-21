import { Injectable, NotFoundException } from '@nestjs/common';
import type { PdpContent } from '@repo/types';
import { CatalogRepository } from '../catalog/catalog.repository';
import { ShoppingAssistantService } from '../ai/customer/shopping-assistant.service';
import { ProductQaRepository } from './product-qa.repository';

@Injectable()
export class ProductQaService {
  constructor(
    private readonly repo: ProductQaRepository,
    private readonly catalog: CatalogRepository,
    private readonly shoppingAi: ShoppingAssistantService,
  ) {}

  async listQuestions(productId: string) {
    const questions = await this.repo.listByProduct(productId);
    const answerMap = await this.repo.listAnswersForQuestions(questions.map((q) => q.id));
    return questions.map((q) => ({
      id: q.id,
      question: q.question,
      createdAt: q.createdAt?.toISOString() ?? new Date().toISOString(),
      authorName: q.authorName,
      answers: (answerMap.get(q.id) ?? []).map((a) => ({
        answer: a.answer,
        isOfficial: a.isOfficial,
        createdAt: a.createdAt?.toISOString() ?? new Date().toISOString(),
        authorName: a.authorName,
      })),
    }));
  }

  async askQuestion(userId: string, productId: string, question: string) {
    const [product] = await this.catalog.findProduct(productId);
    if (!product) throw new NotFoundException('Product not found');
    const [row] = await this.repo.createQuestion({ productId, userId, question, status: 'pending' });
    return row;
  }

  async assistantAnswer(productId: string, question: string) {
    try {
      return await this.shoppingAi.answerProduct(productId, question);
    } catch {
      return this.assistantAnswerRules(productId, question);
    }
  }

  private async assistantAnswerRules(productId: string, question: string) {
    const [product] = await this.catalog.findProduct(productId);
    if (!product) throw new NotFoundException('Product not found');
    const [variants, specs, reviews] = await Promise.all([
      this.catalog.getVariants(productId),
      this.catalog.getSpecifications(productId),
      this.catalog.listReviewsByProduct(productId, 3, 0, 'rating_desc'),
    ]);
    const pdp = (product.pdpContent ?? {}) as PdpContent;
    const q = question.toLowerCase();

    if (/age|old|year|month/.test(q)) {
      const min = product.ageMin != null ? Math.floor(product.ageMin / 12) : null;
      const max = product.ageMax != null ? Math.floor(product.ageMax / 12) : null;
      if (min != null && max != null) {
        return { answer: `This toy is recommended for ages ${min}–${max} years. Always supervise younger children during play.` };
      }
      return { answer: 'Age guidance is not specified for this product. Please check the product description or contact support.' };
    }

    if (/safe|certif|non.?toxic|bpa/.test(q)) {
      const certs = product.safetyCertifications as string[] | null;
      if (certs?.length) {
        return { answer: `Safety certifications: ${certs.join(', ')}. All Khilona products meet Indian toy safety standards.` };
      }
      return { answer: 'This product meets standard toy safety requirements. Look for BIS/ISI marks on the packaging for certified items.' };
    }

    if (/stock|available|deliver/.test(q)) {
      const inv = await this.catalog.getVariantInventory(variants.map((v) => v.id));
      const available = variants.some((v) => {
        const row = inv.get(v.id);
        return row && row.quantity - row.reservedQuantity > 0;
      });
      return { answer: available
        ? 'This item is currently in stock. Enter your pincode on the product page for delivery estimates.'
        : 'This item may be out of stock for some variants. Try another option or use Notify Me when available.' };
    }

    if (/weight|heavy|light|gram|kg/.test(q)) {
      const w = variants.find((v) => v.weightGrams)?.weightGrams;
      if (w) return { answer: `The product weighs approximately ${w} grams (${(w / 1000).toFixed(2)} kg).` };
    }

    if (/size|dimension|big|small/.test(q) && pdp.sizeComparison) {
      return { answer: `${pdp.sizeComparison.label}: ${pdp.sizeComparison.description}` };
    }

    if (/box|include|come with/.test(q) && pdp.boxContents?.length) {
      const items = pdp.boxContents.map((b) => b.quantity ? `${b.name} (×${b.quantity})` : b.name).join(', ');
      return { answer: `What's in the box: ${items}` };
    }

    if (/review|rating|good|quality/.test(q)) {
      const avg = product.averageRating ? parseFloat(product.averageRating) : 0;
      if (product.reviewCount > 0) {
        const snippet = reviews[0]?.comment?.slice(0, 120);
        return { answer: `Rated ${avg.toFixed(1)}/5 from ${product.reviewCount} reviews.${snippet ? ` A parent says: "${snippet}…"` : ''}` };
      }
      return { answer: 'No reviews yet for this product. Be the first to share your experience!' };
    }

    const specMatch = specs.find((s) => q.includes(s.specKey.toLowerCase()) || q.includes(s.specValue.toLowerCase()));
    if (specMatch) {
      return { answer: `${specMatch.specKey}: ${specMatch.specValue}` };
    }

    if (pdp.faqs?.length) {
      const faq = pdp.faqs.find((f) => q.includes(f.question.toLowerCase().slice(0, 20)) || f.question.toLowerCase().includes(q.slice(0, 15)));
      if (faq) return { answer: faq.answer };
    }

    return {
      answer: `I can help with age suitability, safety, stock, size, and reviews for ${product.name}. Try asking "What age is this for?" or "Is it safe for toddlers?"`,
      source: 'rules',
    };
  }
}
