import { describe, expect, it } from 'vitest';
import { contentSectionsToPdpContent, repairFaqs } from '../../../../packages/types/src/product-view';

const blank = (question: string) => ({ question, answer: '' });

describe('repairFaqs', () => {
  it('pairs a question with the following "Answer:" entry', () => {
    expect(repairFaqs([blank('How tall is it?'), blank('Answer: It is 23 cm tall.')])).toEqual([
      { question: 'How tall is it?', answer: 'It is 23 cm tall.' },
    ]);
  });

  it('strips Q1. labels and pairs a plain-statement answer', () => {
    const out = repairFaqs([
      blank('Q1. What is it?'),
      blank('An anime-inspired figure.'),
      blank('Q2. Where can I display it?'),
      blank('On a desk or shelf.'),
    ]);
    expect(out).toEqual([
      { question: 'What is it?', answer: 'An anime-inspired figure.' },
      { question: 'Where can I display it?', answer: 'On a desk or shelf.' },
    ]);
  });

  it('keeps well-formed pairs untouched', () => {
    const ok = [{ question: 'Is it safe?', answer: 'Yes, for ages 8+.' }];
    expect(repairFaqs(ok)).toEqual(ok);
  });

  it('drops questions that have no recoverable answer', () => {
    expect(repairFaqs([blank('Is it safe?'), blank('Does it float?')])).toEqual([]);
  });

  it('is applied when building PDP content', () => {
    const out = contentSectionsToPdpContent([
      { section: 'faqs', items: [blank('Needs batteries?'), blank('Answer: No.')] },
    ] as never);
    expect(out.faqs).toEqual([{ question: 'Needs batteries?', answer: 'No.' }]);
  });
});

describe('productJsonLd open-ended age', () => {
  const base = { name: 'X', slug: 'x', basePrice: '100', inStock: true, ageMinMonths: 96 };
  it('omits suggestedMaxAge when age_max is the 999 open-ended sentinel', async () => {
    const { productJsonLd } = await import('../json-ld');
    const ld = productJsonLd({ ...base, ageMaxMonths: 999 } as never) as { audience?: Record<string, unknown> };
    expect(ld.audience?.suggestedMinAge).toBeDefined();
    expect(ld.audience?.suggestedMaxAge).toBeUndefined();
  });
  it('keeps a real upper bound', async () => {
    const { productJsonLd } = await import('../json-ld');
    const ld = productJsonLd({ ...base, ageMaxMonths: 216 } as never) as { audience?: { suggestedMaxAge?: { value: number } } };
    expect(ld.audience?.suggestedMaxAge?.value).toBe(18);
  });
});
