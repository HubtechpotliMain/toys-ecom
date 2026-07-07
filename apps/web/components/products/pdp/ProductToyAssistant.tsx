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
    <section className="space-y-4 rounded-xl border bg-card p-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Bot className="h-5 w-5 text-primary" /> Toy Assistant
      </h2>
      <div className="max-h-64 space-y-3 overflow-y-auto rounded-lg bg-muted/50 p-3">
        {messages.map((m, i) => (
          <div key={i} className={`text-sm ${m.role === 'user' ? 'text-right' : ''}`}>
            <span className={`inline-block rounded-lg px-3 py-2 ${m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-background'}`}>
              {m.text}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <Button key={s} type="button" size="sm" variant="outline" onClick={() => send(s)}>{s}</Button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => { e.preventDefault(); send(input); }}
      >
        <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about this toy…" className="min-h-11" disabled={loading} />
        <Button type="submit" size="icon" className="min-h-11 min-w-11" disabled={loading} aria-label="Send">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </section>
  );
}
