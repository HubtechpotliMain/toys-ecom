'use client';

import { useEffect, useState } from 'react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { productQaApi } from '@/lib/api';
import type { ProductQuestionItem } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';

interface ProductQAProps {
  productId: string;
}

export function ProductQA({ productId }: ProductQAProps) {
  const { token, isAuthenticated } = useAuth();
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
    <section className="space-y-4">
      <h2 className="font-display text-lg font-bold text-surface-ink">Have a question about this toy?</h2>
      {items.length > 0 && (
        <Input
          placeholder="Search questions…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search questions"
          className="h-11 max-w-sm rounded-sm"
        />
      )}
      <div className="divide-y divide-surface-ink/10 border-t border-surface-ink/10">
        {filtered.map((q) => (
          <div key={q.id} className="py-3">
            <p className="font-medium text-surface-ink">Q: {q.question}</p>
            {q.answers.map((a, i) => (
              <p key={i} className="mt-1.5 text-sm text-surface-ink-muted">
                {a.isOfficial && <span className="mr-1 font-medium text-forest-600">Official · </span>}
                A: {a.answer}
              </p>
            ))}
            {!q.answers.length && <p className="mt-1.5 text-sm text-surface-ink-muted">Awaiting answer…</p>}
          </div>
        ))}
        {!filtered.length && (
          <p className="py-3 text-sm text-surface-ink-muted">
            No questions yet — ask us anything about this toy.
          </p>
        )}
      </div>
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
        <p className="text-sm text-surface-ink-muted">Sign in to ask a question.</p>
      )}
    </section>
  );
}
