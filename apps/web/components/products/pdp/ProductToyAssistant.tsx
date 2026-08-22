'use client';

import { useEffect, useRef, useState } from 'react';
import { Bot, Loader2, Send } from 'lucide-react';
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
  categoryName?: string | null;
  productTypeCode?: string | null;
  ageMin?: number | null;
  ageMax?: number | null;
}

// Return category-appropriate suggested questions so every product type gets
// relevant prompts rather than a generic set.
function getSuggestions(categoryName?: string | null, productTypeCode?: string | null): string[] {
  const cat = (categoryName ?? '').toLowerCase();
  const type = (productTypeCode ?? '').toLowerCase();
  const combined = `${cat} ${type}`;

  if (/rc|remote.control|radio.control|car|vehicle|drone|helicopter/.test(combined)) {
    return [
      'What age is this for?',
      'Does it include a remote?',
      'How long does the battery last?',
      'Is it suitable for outdoor use?',
    ];
  }
  if (/stem|science|math|coding|robot|experiment|kit|learning|education/.test(combined)) {
    return [
      'What skills does it develop?',
      'What age is it suitable for?',
      'Is it good as a birthday gift?',
      'What\'s included in the kit?',
    ];
  }
  if (/doll|barbie|fashion|dress|princess|baby.doll/.test(combined)) {
    return [
      'What accessories are included?',
      'What age is it suitable for?',
      'Is it washable or easy to clean?',
      'Is it safe for young children?',
    ];
  }
  if (/puzzle|jigsaw|brain|logic|strategy/.test(combined)) {
    return [
      'How many pieces does it have?',
      'What age is it suitable for?',
      'Is it easy or challenging?',
      'What skills does it build?',
    ];
  }
  if (/art|craft|paint|draw|colour|clay|creative/.test(combined)) {
    return [
      'What materials are included?',
      'What age is it suitable for?',
      'Is it mess-free?',
      'Is this a good gift?',
    ];
  }
  if (/outdoor|sport|ball|cycle|scooter|ride|garden/.test(combined)) {
    return [
      'What age is recommended?',
      'Is it suitable for indoor use too?',
      'What safety features does it have?',
      'When will it be delivered?',
    ];
  }
  if (/baby|infant|toddler|0.2|newborn/.test(combined)) {
    return [
      'Is it safe for toddlers?',
      'What age is it suitable for?',
      'Is it BPA-free?',
      'What does it help develop?',
    ];
  }
  // General / catch-all
  return [
    'What age is this for?',
    'Is this a good birthday gift?',
    'What\'s included in the box?',
    'When can it arrive?',
  ];
}

export function ProductToyAssistant({
  productId,
  productName,
  categoryName,
  productTypeCode,
}: ProductToyAssistantProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      text: `Hi! I can help you with questions about ${productName}. Ask me about age, safety, features, or anything else.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const suggestions = getSuggestions(categoryName, productTypeCode);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setMessages((m) => [...m, { role: 'user', text: trimmed }]);
    setInput('');
    setLoading(true);
    try {
      const res = await productAssistantApi.ask(productId, trimmed);
      setMessages((m) => [
        ...m,
        { role: 'assistant', text: res.data?.answer ?? 'I don\'t have confirmed information about that.' },
      ]);
    } catch {
      setMessages((m) => [
        ...m,
        { role: 'assistant', text: 'Toy Assistant is temporarily unavailable. Please try again.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pointer-events-none fixed bottom-24 right-4 z-50 w-[min(22rem,calc(100vw-1.5rem))] md:right-6 md:bottom-6">
      <section
        className="pointer-events-auto overflow-hidden rounded-2xl border border-surface-ink/10 bg-white shadow-[0_22px_60px_rgba(15,23,42,0.18)] ring-1 ring-surface-ink/5"
        aria-label="AI Toy Assistant"
      >
        <div className="flex items-center gap-3 border-b border-surface-ink/8 bg-surface-cloud/40 px-4 py-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-spark-500">
            <Bot className="h-4 w-4 text-surface-ink" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-sm font-bold text-surface-ink">Toy Assistant</h2>
            <p className="truncate text-[11px] text-surface-ink-muted">Product guide for {productName}</p>
          </div>
          <span className="flex items-center gap-1 rounded-full bg-forest-500/10 px-2 py-0.5 text-[10px] font-medium text-forest-600">
            <span className="h-1.5 w-1.5 rounded-full bg-forest-500" aria-hidden /> Online
          </span>
        </div>

        <div className="max-h-60 overflow-y-auto px-3 py-3">
          <div className="space-y-3">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[82%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'rounded-br-sm bg-surface-ink text-white'
                      : 'rounded-bl-sm bg-surface-cloud text-surface-ink'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm bg-surface-cloud px-3 py-2">
                  <Loader2 className="h-4 w-4 animate-spin text-surface-ink-muted" />
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-surface-ink/8 px-3 py-2.5">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => send(s)}
              disabled={loading}
              className="rounded-full border border-surface-ink/15 bg-surface-cloud/60 px-2.5 py-1 text-[11px] font-medium text-surface-ink transition-colors hover:border-spark-500 hover:bg-spark-500/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>

        <div className="border-t border-surface-ink/8 px-3 py-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about this toy…"
              className="h-9 rounded-full border-surface-ink/15 bg-surface-cloud/40 text-sm"
              disabled={loading}
              aria-label="Your question"
            />
            <Button
              type="submit"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-full bg-spark-500 text-surface-ink hover:bg-spark-600 disabled:opacity-50"
              disabled={loading || !input.trim()}
              aria-label="Send question"
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
}
