import { ChevronDown } from 'lucide-react';
import { cmsApi } from '@/lib/api';
import type { Faq } from '@/lib/api-types';
import { JsonLd } from '@/components/seo/JsonLd';
import { faqJsonLd } from '@/lib/json-ld';
import { ContentPageShell } from '@/components/content/page-kit';
import { HELP_RELATED } from '@/components/content/page-kit/related';

export const revalidate = 300;

/** Groups FAQs by category, keeping the order in which categories first appear. */
function groupFaqs(faqs: Faq[]): Array<[string, Faq[]]> {
  const groups = new Map<string, Faq[]>();
  for (const faq of faqs) {
    const key = faq.category?.trim() || 'General';
    groups.set(key, [...(groups.get(key) ?? []), faq]);
  }
  return [...groups.entries()];
}

/**
 * Server-rendered so every question and answer is in the HTML. The page used
 * to fetch its FAQs in the browser after load, so crawlers and answer engines
 * saw a page with almost no text (72 words in the October 2026 crawl), while
 * the FAQPage JSON-LD only appeared after hydration. Native <details> gives
 * the accordion without client JavaScript, and the structured data is built
 * from exactly the list that is rendered.
 *
 * An API failure is thrown, not swallowed: on a cached page ISR keeps the last
 * good render instead of caching an empty FAQ page.
 */
export default async function FaqPage() {
  const res = await cmsApi.getFaqs();
  const faqs = res.data ?? [];
  const grouped = groupFaqs(faqs);

  return (
    <ContentPageShell
      eyebrow="Help Center"
      title="Frequently asked questions"
      description="Clear answers about delivery charges, payments, returns, refunds and choosing toys at Khilona Junction."
      breadcrumbLabel="FAQs"
      related={HELP_RELATED.filter((l) => l.href !== '/faq')}
    >
      {faqs.length > 0 && (
        <JsonLd data={faqJsonLd(faqs.slice(0, 40).map((f) => ({ question: f.question, answer: f.answer })))} />
      )}
      {grouped.map(([category, items]) => (
        <section key={category} className="mb-8" aria-labelledby={`faq-${slugify(category)}`}>
          <h2 id={`faq-${slugify(category)}`} className="mb-4 font-display text-xl font-bold text-[#0B1220]">
            {category}
          </h2>
          <div className="space-y-2">
            {items.map((faq) => (
              <details
                key={faq.id}
                className="group rounded-2xl border border-black/5 bg-white/80 shadow-soft backdrop-blur-sm"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 text-left font-medium text-[#0B1220] [&::-webkit-details-marker]:hidden">
                  <h3 className="text-base font-medium">{faq.question}</h3>
                  <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <p className="border-t border-black/5 px-4 py-3 text-sm text-[#394150]">{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
      {faqs.length === 0 && <p className="py-12 text-center text-[#394150]">No FAQs available yet.</p>}
    </ContentPageShell>
  );
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
