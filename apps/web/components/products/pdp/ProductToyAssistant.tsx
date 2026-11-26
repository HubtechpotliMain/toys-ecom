'use client';

import { useEffect, useRef, useState } from 'react';
import { Bot, Loader2, MessageCircleQuestion, Send, X } from 'lucide-react';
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
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  const openAssistant = () => {
    setError(null);
    setIsOpen(true);
  };

  const closeAssistant = () => {
    setError(null);
    setIsOpen(false);
  };

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setError(null);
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
      setError('Toy Assistant is temporarily unavailable. Please try again in a moment.');
      setMessages((m) => [
        ...m,
        { role: 'assistant', text: 'Toy Assistant is temporarily unavailable. Please try again in a moment.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) {
    return (
      <>
        {/* Below lg the guide is an ordinary row in the page, next to the
            Q&A — not a floating pill. On a phone the pill was a second
            yellow call to action, sat on top of the cookie notice's Accept
            button, and between md and lg hid behind the bottom nav. */}
        <button
          type="button"
          onClick={openAssistant}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-surface-ink/10 bg-white p-4 text-left transition-colors hover:border-surface-ink/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-surface-ink lg:hidden"
        >
          <MessageCircleQuestion className="h-5 w-5 shrink-0 text-surface-ink" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-surface-ink">Have a question about this toy?</span>
            <span className="block text-xs text-surface-ink-muted">Ask the Toy Guide about age, safety or what&apos;s in the box</span>
          </span>
        </button>
        <FloatingLauncher onOpen={openAssistant} />
      </>
    );
  }

  return (
    <div className="fixed inset-x-3 bottom-[calc(var(--kj-bottom-chrome,calc(3.5rem+env(safe-area-inset-bottom)))+0.75rem)] z-50 lg:inset-x-auto lg:bottom-6 lg:right-6 lg:w-[22rem]">
      <section
        className="pointer-events-auto overflow-hidden rounded-[20px] border border-[#eadfb2] bg-white shadow-[0_20px_48px_rgba(15,23,42,0.14)] ring-1 ring-[#f4efe5]"
        aria-label="Toy guide"
      >
        <div className="flex items-center gap-3 border-b border-[#f2ebd8] bg-[#fffaf0] px-4 py-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFD400] text-[#1d1d1b]">
            <Bot className="h-4 w-4" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-sm font-bold text-[#1d1d1b]">Toy Guide</h2>
            <p className="truncate text-[11px] text-[#5f5b52]">Ask about {productName}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 rounded-full bg-[#fff3bf] px-2 py-0.5 text-[10px] font-semibold text-[#7a5b00]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#d8aa00]" aria-hidden /> Help
            </span>
            <button
              type="button"
              onClick={closeAssistant}
              aria-label="Close toy guide"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#5f5b52] transition-colors hover:bg-white hover:text-[#1d1d1b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>

        <div className="max-h-60 overflow-y-auto px-3 py-3">
          <div className="space-y-3">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[82%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'rounded-br-sm bg-[#1d1d1b] text-white'
                      : 'rounded-bl-sm bg-[#f6f3ee] text-[#211f1b]'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {error && (
              <div className="rounded-xl border border-[#f2d76b] bg-[#fff7de] px-3 py-2 text-xs text-[#7a5b00]">
                {error}
              </div>
            )}
            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm bg-[#f6f3ee] px-3 py-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#5f5b52]" />
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-[#f2ebd8] bg-[#fffdf8] px-3 py-2.5">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => send(s)}
              disabled={loading}
              className="rounded-full border border-[#e8dfc9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#2f2b26] transition-colors hover:border-[#f0c931] hover:bg-[#fff5c8] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>

        <div className="border-t border-[#f2ebd8] px-3 py-3">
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
              className="h-9 rounded-full border-[#e8dfc9] bg-[#f9f7f3] text-sm text-[#1d1d1b] placeholder:text-[#6e6a63]"
              disabled={loading}
              aria-label="Your question"
            />
            <Button
              type="submit"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-full bg-[#FFD400] text-[#1d1d1b] hover:bg-[#f4c900] disabled:opacity-50"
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

/**
 * The floating "Need help?" pill — large screens only, where there is no
 * bottom chrome for it to collide with and the page is long enough that an
 * inline row would be far from the buy column.
 */
function FloatingLauncher({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="fixed bottom-6 right-6 z-50 hidden lg:block">
      <button
        type="button"
        onClick={onOpen}
        aria-label="Open Toy Guide"
        className="pointer-events-auto flex items-center gap-2 rounded-full border border-surface-ink/10 bg-white px-4 py-2.5 text-sm font-semibold text-surface-ink shadow-md transition-colors hover:border-surface-ink/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-surface-ink focus-visible:ring-offset-2"
      >
        <MessageCircleQuestion className="h-4 w-4" aria-hidden />
        <span>Need help?</span>
      </button>
    </div>
  );
}
