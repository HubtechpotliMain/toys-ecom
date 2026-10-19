'use client';

import { FormEvent, useState } from 'react';
import { ShopContainer } from '@/components/layout/ShopContainer';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import { cxApi } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';
import { clientAuth } from '@/lib/auth-client';

type Msg = { role: 'user' | 'assistant'; text: string };

export default function ShoppingAssistantPage() {
  const { token } = useAuth();
  const guestId = clientAuth.getGuestId();
  const [message, setMessage] = useState('');
  const [intent, setIntent] = useState('general');
  const [loading, setLoading] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [error, setError] = useState<string | null>(null);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    const userMsg = message.trim();
    setMessage('');
    setMsgs((m) => [...m, { role: 'user', text: userMsg }]);
    setLoading(true);
    setError(null);
    try {
      const res = await cxApi.assistant(
        { message: userMsg, intent, context: msgs.map((x) => `${x.role}: ${x.text}`).join('\n') },
        token,
        guestId,
      );
      setMsgs((m) => [...m, { role: 'assistant', text: res.data?.reply ?? 'Sorry, try again.' }]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Assistant unavailable');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ShopContainer>
      <div className="py-10 max-w-2xl mx-auto">
        <SectionHeader
          title="AI Shopping Assistant"
          subtitle="Gift ideas, age picks, budget finds, and toy comparisons"
        />
        <div className="mt-4 flex flex-wrap gap-2">
          {['general', 'gift', 'toy_finder', 'age', 'budget', 'learning', 'festival', 'birthday', 'compare'].map(
            (i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIntent(i)}
                className={`rounded-friendly border px-3 py-1 text-xs ${
                  intent === i ? 'border-joy-500 bg-joy-50' : 'border-border'
                }`}
              >
                {i.replace('_', ' ')}
              </button>
            ),
          )}
        </div>
        <div className="mt-6 min-h-[240px] space-y-3 rounded-friendly border border-border p-4">
          {msgs.length === 0 && (
            <p className="text-sm text-muted-foreground">Ask anything — e.g. &quot;STEM toys under ₹1500 for age 6&quot;</p>
          )}
          {msgs.map((m, idx) => (
            <div
              key={idx}
              className={`text-sm ${m.role === 'user' ? 'text-right font-medium' : 'text-left text-muted-foreground'}`}
            >
              {m.text}
            </div>
          ))}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <form onSubmit={(e) => void send(e)} className="mt-4 flex gap-2">
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Ask the assistant…"
            className="flex-1 rounded-friendly border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-joy-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded-friendly bg-spark-500 px-4 py-2 text-sm font-medium text-surface-ink disabled:opacity-50"
          >
            {loading ? '…' : 'Send'}
          </button>
        </form>
      </div>
    </ShopContainer>
  );
}
