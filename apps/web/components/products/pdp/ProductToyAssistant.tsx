'use client';

import { useState } from 'react';
import { Bot, Send } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { productAssistantApi } from '@/lib/api';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

interface ProductToyAssistantProps {
  productId: string;
  productName: string;
}

const SUGGESTIONS = [
  'What age is this for?',
  'Is it safe for toddlers?',
  'Is it in stock?',
  'What do parents say?',
];

export function ProductToyAssistant({ productId, productName }: ProductToyAssistantProps) {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', text: `Hi! I can help you learn about ${productName}. Ask about age, safety, size, or reviews.` },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const send = async (text: string) => {
    if (!text.trim()) return;
    setMessages((m) => [...m, { role: 'user', text }]);
    setInput('');
    setLoading(true);
    try {
      const res = await productAssistantApi.ask(productId, text);
      setMessages((m) => [...m, { role: 'assistant', text: res.data?.answer ?? 'Sorry, I could not answer that.' }]);
    } catch {
      setMessages((m) => [...m, { role: 'assistant', text: 'Something went wrong. Please try again.' }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-4 border border-surface-ink/10 bg-surface-cloud/60 p-5">
      <div>
        <h2 className="flex items-center gap-1.5 font-display text-lg font-bold text-surface-ink">
          <Bot className="h-4 w-4 text-spark-600" aria-hidden /> Toy Assistant
        </h2>
        <p className="mt-0.5 text-sm text-surface-ink-muted">Curious about this toy? Ask away.</p>
      </div>
      <div className="max-h-64 space-y-3 overflow-y-auto">
        {messages.map((m, i) => (
          <div key={i} className={`text-sm ${m.role === 'user' ? 'text-right' : ''}`}>
            <span
              className={`inline-block max-w-[85%] px-3 py-2 ${
                m.role === 'user' ? 'bg-surface-ink text-white' : 'bg-white text-surface-ink'
              }`}
            >
              {m.text}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => send(s)}
            className="rounded-full border border-surface-ink/15 bg-white px-3 py-1.5 text-xs font-medium text-surface-ink transition-colors hover:border-surface-ink/40"
          >
            {s}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => { e.preventDefault(); send(input); }}
      >
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about this toy…"
          className="h-11 rounded-sm border-surface-ink/15 bg-white"
          disabled={loading}
        />
        <Button
          type="submit"
          size="icon"
          className="h-11 w-11 shrink-0 rounded-sm bg-spark-500 text-surface-ink hover:bg-spark-600"
          disabled={loading}
          aria-label="Send"
        >
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </section>
  );
}
