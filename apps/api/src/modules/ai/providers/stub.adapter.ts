import { Injectable, Logger } from '@nestjs/common';
import type {
  AiCompletionInput,
  AiCompletionResult,
  AiProviderAdapter,
} from '../gateway/gateway.types';

/**
 * Deterministic offline provider for local tests only.
 * Never invent identical SEO for real products — throw so production surfaces missing API keys.
 */
@Injectable()
export class StubProviderAdapter implements AiProviderAdapter {
  readonly code = 'stub' as const;
  private readonly logger = new Logger(StubProviderAdapter.name);

  isConfigured() {
    return true;
  }

  async complete(input: AiCompletionInput): Promise<AiCompletionResult> {
    const user = input.messages.find((m) => m.role === 'user')?.content ?? '';
    const system = input.messages.find((m) => m.role === 'system')?.content ?? '';
    const combined = `${system}\n${user}`;
    const wantsJson = input.responseFormat !== 'text';

    // SEO / product content must never silently return identical placeholders.
    if (
      wantsJson &&
      (combined.includes('meta_title') ||
        combined.includes('meta_description') ||
        combined.includes('seo.product_meta') ||
        /Product [Nn]ame:/.test(combined))
    ) {
      this.logger.error(
        'Stub provider blocked for SEO/product generation — configure OPENAI_API_KEY or GEMINI_API_KEY (and set AI_ALLOW_STUB=false in production)',
      );
      throw new Error(
        'AI stub provider cannot generate unique SEO. Set OPENAI_API_KEY or GEMINI_API_KEY on Railway, and ensure AI_ALLOW_STUB is not true in production.',
      );
    }

    let content: string;
    if (wantsJson) {
      if (user.includes('translated_text') || user.includes('sourceLocale')) {
        content = JSON.stringify({ translated_text: 'Stub translated text for testing' });
      } else if (user.includes('Gift advisor') || user.includes('search_query')) {
        content = JSON.stringify({
          search_query: 'educational toys',
          max_price_inr: 2000,
          explanation: 'Here are thoughtful educational toy ideas for curious kids.',
          chips: ['Under ₹1000', 'For ages 5–7', 'STEM toys', 'Birthday gifts'],
        });
      } else if (user.includes('natural-language toy store search') || user.includes('search_terms')) {
        content = JSON.stringify({
          search_terms: 'building blocks kids',
          intent_summary: 'Looking for building block toys for children',
          category_hint: 'educational',
          max_price_inr: null,
          min_price_inr: null,
        });
      } else if (user.includes('shopping assistant') || (user.includes('Customer message') && user.includes('context'))) {
        content = JSON.stringify({
          reply: 'We deliver across India. Most orders arrive in 3–7 business days.',
          escalate: false,
        });
      } else if (user.includes('product question') || user.includes('Question:')) {
        content = JSON.stringify({
          answer: 'This toy is suitable for ages 3+ with adult supervision.',
        });
      } else if (user.includes('support assistant') || user.includes('Order context')) {
        content = JSON.stringify({
          reply: 'You can track your order from Account → Orders. Returns are accepted within 7 days of delivery.',
          escalate: false,
        });
      } else if (user.includes('campaignName') || user.includes('headline')) {
        content = JSON.stringify({
          headline: 'Stub campaign headline',
          body: 'Stub campaign body for premium toys.',
          cta: 'Shop now',
        });
      } else if (user.includes('subjectHint') || (user.includes('subject') && user.includes('preheader'))) {
        content = JSON.stringify({
          subject: 'Stub email subject',
          preheader: 'Stub preheader text',
          body: 'Stub email body for toy lovers.',
        });
      } else if (user.includes('alt_text') && !user.includes('caption')) {
        const idMatch = user.match(/imageId["\s:=]+([a-f0-9-]{8,})/i);
        const idxMatch = user.match(/imageIndex["\s:=]+(\d+)/i);
        const roleMatch = user.match(/imageRole["\s:=]+([a-z0-9_]+)/i);
        const nameMatch = user.match(/productName["\s:=]+([^"\n,}]+)/i);
        const shortId = (idMatch?.[1] ?? 'img').slice(0, 8);
        const idx = idxMatch?.[1] ?? '1';
        const role = roleMatch?.[1] ?? 'gallery';
        const pname = (nameMatch?.[1] ?? 'Toy product').trim();
        content = JSON.stringify({
          alt_text: `${pname} ${role} photo ${idx} (${shortId})`,
        });
      } else if (user.includes('seo_filename') || user.includes('accessibility_description')) {
        content = JSON.stringify({
          alt_text: 'Toy product image',
          caption: 'Premium toy for kids',
          seo_filename: 'toy-product-image',
          tags: ['toys', 'kids', 'premium'],
          accessibility_description: 'A colorful toy suitable for children.',
        });
      } else {
        content = JSON.stringify({
          name: 'Stub Product Name',
          short_description: 'Stub short description for a toy product.',
          description: 'Stub long description for testing the AI gateway.',
          product_tags: 'toys, kids, learning, india',
        });
      }
    } else {
      content = 'Stub text response';
    }

    const promptTokens = Math.ceil(user.length / 4);
    const completionTokens = Math.ceil(content.length / 4);
    return {
      content,
      model: input.model ?? 'stub-v1',
      provider: 'stub',
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
    };
  }

  async *stream(input: AiCompletionInput): AsyncIterable<string> {
    const result = await this.complete(input);
    for (const ch of result.content) {
      yield ch;
    }
  }
}
