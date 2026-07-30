'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { cmsApi } from '@/lib/api';
import { FOOTER_COLORS } from './footer-data';
import { StationSign } from './FooterDecor';

const PERKS = ['Exclusive Offers', 'Early Access', 'Birthday Coupons', 'New Arrivals'] as const;

export function FooterNewsletter() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');

  const handleSubscribe = async (e: React.FormEvent) => {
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
    <section className="relative px-4 py-12 md:py-14">
      <div className="container mx-auto max-w-5xl">
        <StationSign label="Newsletter" />
        <div className="grid gap-8 md:grid-cols-[1.1fr_1fr] md:items-center">
          <div>
            <h2
              className="font-display text-2xl font-bold tracking-tight md:text-3xl"
              style={{ color: FOOTER_COLORS.ink }}
            >
              Join Khilona Junction Club
            </h2>
            <p className="mt-2 text-sm md:text-base" style={{ color: FOOTER_COLORS.muted }}>
              Get station updates delivered to your inbox.
            </p>
            <ul className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PERKS.map((perk) => (
                <li
                  key={perk}
                  className="flex items-center gap-2 text-sm font-medium"
                  style={{ color: FOOTER_COLORS.ink }}
                >
                  <span
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold"
                    style={{ backgroundColor: FOOTER_COLORS.ctaBg, color: FOOTER_COLORS.ink }}
                    aria-hidden
                  >
                    ✓
                  </span>
                  {perk}
                </li>
              ))}
            </ul>
          </div>

          <form onSubmit={handleSubscribe} className="space-y-3">
            <label className="sr-only" htmlFor="footer-newsletter-email">
              Email address
            </label>
            <input
              id="footer-newsletter-email"
              type="email"
              required
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 w-full rounded-xl border-2 bg-white px-4 text-sm outline-none transition focus:ring-2"
              style={{
                borderColor: 'rgba(11,18,32,0.15)',
                color: FOOTER_COLORS.ink,
              }}
            />
            <motion.button
              type="submit"
              disabled={status === 'loading'}
              whileHover={{ scale: 1.02 }}
              whileFocus={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="relative h-12 w-full overflow-hidden text-sm font-bold tracking-wide text-white disabled:opacity-70"
              style={{
                backgroundColor: FOOTER_COLORS.ink,
                clipPath:
                  'polygon(12px 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 12px 100%, 0 50%)',
              }}
            >
              {status === 'loading' ? 'Boarding…' : 'Subscribe'}
            </motion.button>
            {status === 'success' ? (
              <p className="text-xs font-medium" style={{ color: FOOTER_COLORS.ink }}>
                You&apos;re on the train — welcome aboard!
              </p>
            ) : null}
            {status === 'error' ? (
              <p className="text-xs font-medium text-red-700">Could not subscribe. Try again.</p>
            ) : null}
          </form>
        </div>
      </div>
    </section>
  );
}
