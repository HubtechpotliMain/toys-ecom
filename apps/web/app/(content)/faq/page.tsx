'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { cmsApi } from '@/lib/api';
import type { Faq } from '@/lib/api-types';
import { JsonLd } from '@/components/seo/JsonLd';
import { faqJsonLd } from '@/lib/json-ld';
import { cn } from '@/lib/utils';
import { ContentPageShell } from '@/components/content/page-kit';
import { HELP_RELATED } from '@/components/content/page-kit/related';

export default function FaqPage() {
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    cmsApi.getFaqs().then((res) => setFaqs(res.data ?? []));
  }, []);

  const grouped = faqs.reduce<Record<string, Faq[]>>((acc, faq) => {
    const key = faq.category ?? 'General';
    acc[key] = acc[key] ?? [];
    acc[key]!.push(faq);
    return acc;
  }, {});

  return (
    <ContentPageShell
      eyebrow="Help Center"
      title="Frequently asked questions"
      description="Clear answers about orders, payments, shipping, returns, and your Khilona Junction account."
      breadcrumbLabel="FAQs"
      related={HELP_RELATED.filter((l) => l.href !== '/faq')}
    >
      {faqs.length > 0 && (
        <JsonLd
          data={faqJsonLd(
            faqs.slice(0, 40).map((f) => ({ question: f.question, answer: f.answer })),
          )}
        />
      )}
      {Object.entries(grouped).map(([category, items]) => (
        <div key={category} className="mb-8">
          <h2 className="mb-4 font-display text-xl font-bold text-[#0B1220]">{category}</h2>
          <div className="space-y-2">
            {items.map((faq) => (
              <div
                key={faq.id}
                className="rounded-2xl border border-black/5 bg-white/80 shadow-soft backdrop-blur-sm"
              >
                <button
                  type="button"
                  className="flex w-full items-center justify-between p-4 text-left font-medium text-[#0B1220]"
                  onClick={() => setOpenId(openId === faq.id ? null : faq.id)}
                >
                  {faq.question}
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 transition-transform',
                      openId === faq.id && 'rotate-180',
                    )}
                  />
                </button>
                <AnimatePresence>
                  {openId === faq.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <p className="border-t border-black/5 px-4 py-3 text-sm text-[#394150]">
                        {faq.answer}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </div>
      ))}
      {faqs.length === 0 && (
        <p className="py-12 text-center text-[#394150]">No FAQs available yet.</p>
      )}
    </ContentPageShell>
  );
}
