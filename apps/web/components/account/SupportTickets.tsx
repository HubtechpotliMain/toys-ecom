'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CircleHelp,
  CreditCard,
  LifeBuoy,
  RotateCcw,
  Truck,
} from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Textarea } from '@repo/ui/textarea';
import { supportApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';
import { AccountEmpty, Panel, RowLink, RowList, Section } from './ui/primitives';
import { RowListSkeleton } from './ui/skeletons';
import { StatusText } from './ui/status';

/**
 * Self-serve first, ticket second. Every destination below is an existing
 * route in this app — nothing is linked that does not resolve, and there is
 * no invented live-chat or phone-callback entry point.
 */
const HELP_LINKS = [
  { href: '/track-order', label: 'Track an order', icon: Truck },
  { href: '/returns', label: 'Returns & replacements', icon: RotateCcw },
  { href: '/refund', label: 'Refunds & payments', icon: CreditCard },
  { href: '/faq', label: 'Frequently asked questions', icon: CircleHelp },
  { href: '/contact', label: 'Contact us', icon: LifeBuoy },
];

export function SupportTickets() {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Auth is via HttpOnly cookie attached by /api/proxy server-side.
  const {
    data: tickets,
    refetch,
    isLoading,
  } = useQuery({
    queryKey: queryKeys.supportTickets,
    queryFn: async () => {
      const res = await supportApi.listTickets('');
      return res.data ?? [];
    },
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await supportApi.createTicket({ email, subject, message }, '');
      setSubject('');
      setMessage('');
      await refetch();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <Section title="Common questions" quiet>
        <Panel>
          <RowList>
            {HELP_LINKS.map((l) => (
              <RowLink key={l.href} href={l.href} label={l.label} icon={l.icon} />
            ))}
          </RowList>
        </Panel>
      </Section>

      <Section title="Your tickets">
        {isLoading ? (
          <RowListSkeleton rows={2} />
        ) : !tickets?.length ? (
          <Panel>
            <AccountEmpty
              icon={LifeBuoy}
              title="No tickets open"
              description="Raise one below and we'll reply by email."
            />
          </Panel>
        ) : (
          <Panel>
            <ul className="divide-y divide-border/70">
              {tickets.map((t) => (
                <li key={t.id} className="min-w-0 px-4 py-3.5">
                  <p className="break-words text-sm font-medium text-foreground">{t.subject}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    #{t.ticketNumber} · {formatDate(t.createdAt)}
                  </p>
                  <span className="mt-1.5 block">
                    <StatusText status={t.status} />
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </Section>

      <Section title="Contact support" description="We usually reply within one business day.">
        <Panel className="p-4 sm:p-6">
          <form onSubmit={handleCreate} className="max-w-md space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="support-email">Email for our reply</Label>
              <Input
                id="support-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="support-subject">Subject</Label>
              <Input
                id="support-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="support-message">How can we help?</Label>
              <Textarea
                id="support-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
                rows={5}
              />
            </div>
            <Button type="submit" disabled={submitting} className="w-full sm:w-auto">
              {submitting ? 'Sending…' : 'Submit ticket'}
            </Button>
          </form>
        </Panel>
      </Section>
    </div>
  );
}
