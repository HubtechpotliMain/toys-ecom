'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { productQaApi } from '@/lib/api';
import type { ProductQuestionItem } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';
import { cn } from '@/lib/utils';
import { PDP_BAND } from './utils';

interface ProductQAProps {
  productId: string;
}

export function ProductQA({ productId }: ProductQAProps) {
  const { token, isAuthenticated } = useAuth();
  const pathname = usePathname();
  const [items, setItems] = useState<ProductQuestionItem[]>([]);
  const [search, setSearch] = useState('');
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    productQaApi.list(productId).then((res) => setItems(res.data ?? []));
  }, [productId]);

  const filtered = items.filter((q) =>
    !search || q.question.toLowerCase().includes(search.toLowerCase()),
  );

  const ask = async () => {
    if (!token || question.length < 10) return;
    setLoading(true);
    try {
      await productQaApi.ask(productId, question, token);
      setQuestion('');
      const res = await productQaApi.list(productId);
      setItems(res.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className={cn(PDP_BAND, 'space-y-4')}>
      <h2 className="font-display text-lg font-bold text-surface-ink md:text-xl">Questions about this product</h2>
      {items.length > 0 && (
        <Input
          placeholder="Search questions…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search questions"
          className="h-11 max-w-sm rounded-sm"
        />
      )}
      {filtered.length ? (
        <div className="divide-y divide-surface-ink/10 border-y border-surface-ink/10">
          {filtered.map((q) => (
            <div key={q.id} className="py-3.5">
              <p className="text-sm font-medium text-surface-ink">{q.question}</p>
              {q.answers.map((a, i) => (
                <p key={i} className="mt-1.5 text-sm leading-relaxed text-surface-ink-muted">
                  {a.isOfficial && <span className="mr-1 font-medium text-forest-600">Official ·</span>}
                  {a.answer}
                </p>
              ))}
              {!q.answers.length && (
                <p className="mt-1.5 text-sm italic text-surface-ink-muted">Awaiting an answer</p>
              )}
            </div>
          ))}
        </div>
      ) : (
        // No border, no dashed frame — the absence of questions is not worth a
        // container of its own.
        <p className="text-sm text-surface-ink-muted">
          {items.length ? 'No questions match your search.' : 'No questions yet.'}
        </p>
      )}
      {isAuthenticated ? (
        <div className="flex gap-2">
          <Input
            placeholder="Ask a question…"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="h-11 rounded-sm"
          />
          <Button
            onClick={ask}
            disabled={loading || question.length < 10}
            className="h-11 rounded-sm bg-spark-500 text-surface-ink hover:bg-spark-600"
          >
            Ask
          </Button>
        </div>
      ) : (
        <Link
          href={`/login?redirect=${encodeURIComponent(pathname ?? '/')}`}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-trust-600 underline underline-offset-2"
        >
          Sign in to ask a question
        </Link>
      )}
    </section>
  );
}
