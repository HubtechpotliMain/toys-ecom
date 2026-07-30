import { describe, expect, it } from 'vitest';
import { resolveGeminiTier } from '../src/modules/ai/config/model-router';

describe('resolveGeminiTier', () => {
  it('routes SEO and product content to fast', () => {
    expect(resolveGeminiTier('seo', 'product_meta')).toBe('fast');
    expect(resolveGeminiTier('product', 'content_pack')).toBe('fast');
    expect(resolveGeminiTier('marketing', 'email_copy')).toBe('fast');
    expect(resolveGeminiTier('translation', 'locale')).toBe('fast');
    expect(resolveGeminiTier('image', 'product_alt')).toBe('fast');
  });

  it('routes customer assistants to smart', () => {
    expect(resolveGeminiTier('cx', 'shopping_assistant')).toBe('smart');
    expect(resolveGeminiTier('cx', 'gift_finder')).toBe('smart');
    expect(resolveGeminiTier('support', 'faq_assistant')).toBe('smart');
    expect(resolveGeminiTier('search', 'nl_intent')).toBe('smart');
  });
});
