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
      <h2 className="text-xl font-semibold">Questions &amp; answers</h2>
      <Input placeholder="Search questions…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search questions" />
      <div className="space-y-4">
        {filtered.map((q) => (
          <div key={q.id} className="rounded-lg border bg-card p-4">
            <p className="font-medium">Q: {q.question}</p>
            {q.answers.map((a, i) => (
              <p key={i} className="mt-2 text-sm text-muted-foreground">
                {a.isOfficial && <span className="mr-1 font-medium text-primary">Official · </span>}
                A: {a.answer}
              </p>
            ))}
            {!q.answers.length && <p className="mt-2 text-sm text-muted-foreground">Awaiting answer…</p>}
          </div>
        ))}
        {!filtered.length && <p className="text-muted-foreground">No questions yet.</p>}
      </div>
      {isAuthenticated ? (
        <div className="flex gap-2">
          <Input placeholder="Ask a question…" value={question} onChange={(e) => setQuestion(e.target.value)} className="min-h-11" />
          <Button onClick={ask} disabled={loading || question.length < 10} className="min-h-11">Ask</Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Sign in to ask a question.</p>
      )}
    </section>
  );
}
