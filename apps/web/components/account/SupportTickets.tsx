'use client';

import { useState } from 'react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Textarea } from '@repo/ui/textarea';
import { supportApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime } from '@/lib/utils';
import { LoadingRows } from '@/components/common/LoadingRows';

export function SupportTickets() {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const token = clientAuth.getAccessToken();
  const { data: tickets, refetch, isLoading } = useQuery({
    queryKey: queryKeys.supportTickets,
    queryFn: async () => {
      const res = await supportApi.listTickets(token!);
      return res.data ?? [];
    },
    enabled: !!token,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSubmitting(true);
    try {
      await supportApi.createTicket({ email, subject, message }, token);
      setSubject('');
      setMessage('');
      await refetch();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <form onSubmit={handleCreate} className="space-y-4 rounded-lg border p-4">
        <h2 className="font-semibold">New ticket</h2>
        <div className="space-y-2">
          <Label htmlFor="support-email">Email</Label>
          <Input id="support-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="support-subject">Subject</Label>
          <Input id="support-subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="support-message">Message</Label>
          <Textarea id="support-message" value={message} onChange={(e) => setMessage(e.target.value)} required rows={4} />
        </div>
        <Button type="submit" disabled={submitting}>{submitting ? 'Sending...' : 'Submit ticket'}</Button>
      </form>

      <div>
        <h2 className="mb-4 font-semibold">Your tickets</h2>
        {isLoading ? (
          <LoadingRows rows={2} />
        ) : !tickets?.length ? (
          <p className="text-muted-foreground">No support tickets yet.</p>
        ) : (
          <ul className="space-y-3">
            {tickets.map((t) => (
              <li key={t.id} className="rounded-lg border p-4">
                <p className="font-medium">{t.subject}</p>
                <p className="text-xs text-muted-foreground">
                  #{t.ticketNumber} · {formatDateTime(t.createdAt)} · <span className="capitalize">{t.status}</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
