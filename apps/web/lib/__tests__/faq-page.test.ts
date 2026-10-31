import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const getFaqs = vi.fn();
vi.mock('@/lib/api', () => ({ cmsApi: { getFaqs: () => getFaqs() } }));

const { default: FaqPage } = await import('../../app/(content)/faq/page');

const FAQS = [
  { id: '1', question: 'How much does delivery cost?', answer: 'Delivery is free on orders of ₹300 or more. Orders below ₹300 have a delivery charge of ₹49.', category: 'Delivery & charges' },
  { id: '2', question: 'Is there an extra charge for Cash on Delivery?', answer: 'Yes. Cash on Delivery orders carry a handling fee of ₹10.', category: 'Delivery & charges' },
  { id: '3', question: 'What is your return policy?', answer: 'Raise a return within 7 days of delivery.', category: 'Returns & refunds' },
];

describe('FAQ page', () => {
  it('renders every question and answer into the HTML, not after hydration', async () => {
    getFaqs.mockResolvedValue({ data: FAQS });
    const html = renderToStaticMarkup(await FaqPage());
    for (const f of FAQS) {
      expect(html).toContain(f.question);
      expect(html).toContain(f.answer.replace('₹', '₹'));
    }
    // Native accordion, no client state needed.
    expect(html.match(/<details/g)?.length).toBe(3);
  });

  it('groups by category in first-seen order', async () => {
    getFaqs.mockResolvedValue({ data: FAQS });
    const html = renderToStaticMarkup(await FaqPage());
    expect(html.indexOf('Delivery &amp; charges')).toBeLessThan(html.indexOf('Returns &amp; refunds'));
  });

  it('emits FAQPage structured data for exactly the rendered questions', async () => {
    getFaqs.mockResolvedValue({ data: FAQS });
    const html = renderToStaticMarkup(await FaqPage());
    const json = html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? '';
    const data = JSON.parse(json.replace(/\u003c/g, '<'));
    expect(data['@type']).toBe('FAQPage');
    expect(data.mainEntity.map((q: { name: string }) => q.name)).toEqual(FAQS.map((f) => f.question));
  });

  it('throws on an API failure so ISR keeps the last good page', async () => {
    getFaqs.mockRejectedValue(Object.assign(new Error('Too Many Requests'), { status: 429 }));
    await expect(FaqPage()).rejects.toThrow('Too Many Requests');
  });
});
