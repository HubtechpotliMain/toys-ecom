'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { cmsApi } from '@/lib/api';
import type { Faq } from '@/lib/api-types';
import { PageHeader } from '@/components/common/PageHeader';
import { JsonLd } from '@/components/seo/JsonLd';
import { faqJsonLd } from '@/lib/json-ld';
import { cn } from '@/lib/utils';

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
    <div className="container mx-auto px-4 py-6 sm:py-8">
      {faqs.length > 0 && (
        <JsonLd
          data={faqJsonLd(
            faqs.slice(0, 40).map((f) => ({ question: f.question, answer: f.answer })),
          )}
        />
      )}
      <PageHeader title="FAQ" description="Frequently asked questions" />
      {Object.entries(grouped).map(([category, items]) => (
        <div key={category} className="mb-8">
          <h2 className="mb-4 text-lg font-semibold">{category}</h2>
          <div className="space-y-2">
            {items.map((faq) => (
              <div key={faq.id} className="rounded-lg border">
                <button
                  type="button"
                  className="flex w-full items-center justify-between p-4 text-left font-medium"
                  onClick={() => setOpenId(openId === faq.id ? null : faq.id)}
                >
                  {faq.question}
                  <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', openId === faq.id && 'rotate-180')} />
                </button>
                <AnimatePresence>
                  {openId === faq.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <p className="border-t px-4 py-3 text-sm text-muted-foreground">{faq.answer}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </div>
      ))}
      {faqs.length === 0 && (
        <p className="text-center text-muted-foreground py-12">No FAQs available yet.</p>
      )}
    </div>
  );
}
