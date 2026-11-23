import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AiContentService } from '../src/modules/ai/services/ai-content.service';

/** Approving a content-pack draft writes exactly one product field and records what it replaced. */
function make(draft: Record<string, unknown>) {
  const repo = {
    findGeneratedContent: vi.fn(async () => ({ id: 'd1', status: 'draft', entityType: 'product', entityId: 'p1', model: 'claude-opus-5-5', ...draft })),
    approveGeneratedContent: vi.fn(async () => [{ id: 'd1', status: 'approved' }]),
    findProducts: vi.fn(async () => [{ name: 'Old name', shortDescription: 'Old short', description: 'Old long' }]),
    updateProductContent: vi.fn(),
    getProductMeta: vi.fn(),
  };
  const pim = {
    upsertContent: vi.fn(async () => ({})),
    upsertSeo: vi.fn(async () => ({})),
    content: vi.fn(async () => [{ section: 'faqs', locale: 'en', items: [{ question: 'Old?', answer: 'Old.' }] }]),
    seo: vi.fn(async () => ({ focusKeyword: 'old keyword' })),
  };
  const audit = { recordSafe: vi.fn() };
  return { svc: new AiContentService(repo as never, pim as never, audit as never), repo, pim, audit };
}

describe('approving content-pack drafts', () => {
  it('writes FAQs to the faqs section and audits the old list', async () => {
    const faqs = [{ question: 'Is it wooden?', answer: 'Yes, beech wood.' }];
    const { svc, pim, audit } = make({ contentType: 'faqs', content: JSON.stringify(faqs) });
    await svc.approve('d1', 'admin');
    expect(pim.upsertContent).toHaveBeenCalledWith('p1', { section: 'faqs', items: faqs, generatedByAi: true });
    expect(audit.recordSafe.mock.calls[0]![1].oldValues).toEqual({ faqs: [{ question: 'Old?', answer: 'Old.' }] });
  });

  it('writes key features to the key_features section', async () => {
    const items = [{ title: 'Beech wood', description: 'Smooth rings.' }];
    const { svc, pim } = make({ contentType: 'key_features', content: JSON.stringify(items) });
    await svc.approve('d1', 'admin');
    expect(pim.upsertContent).toHaveBeenCalledWith('p1', { section: 'key_features', items, generatedByAi: true });
  });

  it('writes the focus keyword through the SEO path', async () => {
    const { svc, pim } = make({ contentType: 'focus_keyword', content: 'wooden stacking rings' });
    await svc.approve('d1', 'admin');
    expect(pim.upsertSeo).toHaveBeenCalledWith('p1', { focusKeyword: 'wooden stacking rings', generatedByAi: true });
  });

  it('records the old description before replacing it', async () => {
    const { svc, repo, audit } = make({ contentType: 'description', content: 'New copy.' });
    await svc.approve('d1', 'admin');
    expect(repo.updateProductContent).toHaveBeenCalledWith('p1', { description: 'New copy.' });
    expect(audit.recordSafe.mock.calls[0]![1].oldValues).toEqual({ description: 'Old long' });
  });

  it('rejects a malformed list and writes nothing', async () => {
    const { svc, pim, repo } = make({ contentType: 'faqs', content: '[{"question":"No answer"}]' });
    await expect(svc.approve('d1', 'admin')).rejects.toBeInstanceOf(BadRequestException);
    expect(pim.upsertContent).not.toHaveBeenCalled();
    expect(repo.approveGeneratedContent).not.toHaveBeenCalled();
  });

  it('acknowledges a missing-facts note without writing to the product', async () => {
    const { svc, pim, repo } = make({ contentType: 'missing_facts', content: '["dimensions"]' });
    await svc.approve('d1', 'admin');
    expect(pim.upsertContent).not.toHaveBeenCalled();
    expect(repo.updateProductContent).not.toHaveBeenCalled();
    expect(repo.approveGeneratedContent).toHaveBeenCalled();
  });
});
