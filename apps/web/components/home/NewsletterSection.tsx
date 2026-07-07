'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { cmsApi } from '@/lib/api';
import { fadeSlideIn } from '@repo/ui/motion';

export function NewsletterSection() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setStatus('loading');
    try {
      await cmsApi.subscribeNewsletter(email);
      setStatus('success');
      setEmail('');
    } catch {
      setStatus('error');
    }
  };

  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-joy-700 to-trust-800 py-16 text-white">
      <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
      <motion.div
        variants={fadeSlideIn}
        initial="initial"
        whileInView="animate"
        viewport={{ once: true }}
        className="container relative mx-auto max-w-2xl px-4 text-center"
      >
        <h2 className="text-section-title text-white">Join the Khilona family</h2>
        <p className="mt-3 text-body-lg text-white/90">
          Get exclusive offers, new arrivals, and parenting tips — no spam, ever.
        </p>
        <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Input
            type="email"
            placeholder="your@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="h-12 flex-1 border-0 bg-white/95 text-foreground"
          />
          <Button
            type="submit"
            size="lg"
            disabled={status === 'loading'}
            className="bg-surface-snow text-joy-700 hover:bg-white"
          >
            {status === 'loading' ? 'Subscribing…' : 'Subscribe'}
          </Button>
        </form>
        {status === 'success' && <p className="mt-3 text-sm text-white/90">You&apos;re in! Welcome aboard.</p>}
        {status === 'error' && <p className="mt-3 text-sm text-white/90">Something went wrong. Please try again.</p>}
      </motion.div>
    </section>
  );
}
