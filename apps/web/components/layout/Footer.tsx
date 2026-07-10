'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { BrandLogo } from '@repo/ui/patterns/brand-logo';
import { cmsApi } from '@/lib/api';
import { FOOTER_SHOP, FOOTER_HELP, FOOTER_COMPANY, SITE_NAME } from '@/lib/navigation';

function FooterLinkGroup({ title, links }: { title: string; links: readonly { href: string; label: string }[] }) {
  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      <ul className="space-y-2">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="text-sm text-muted-foreground hover:text-joy-700">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Footer() {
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
    <footer className="mt-auto border-t border-border/60 bg-surface-mist/50 shadow-soft">
      <div className="container mx-auto px-4 py-12">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <Link href="/" className="inline-block" aria-label={SITE_NAME}>
              <BrandLogo className="h-12 w-auto" />
            </Link>
            <p className="mt-3 max-w-sm text-sm text-muted-foreground">
              India&apos;s premium toy store. Quality, safety, and joy in every box — delivered to your door.
            </p>
            <form onSubmit={handleSubscribe} className="mt-4 flex max-w-sm gap-2">
              <Input
                type="email"
                placeholder="Email for offers"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-10"
              />
              <Button type="submit" disabled={status === 'loading'} className="bg-joy-700 hover:bg-joy-600">
                Join
              </Button>
            </form>
            {status === 'success' && <p className="mt-2 text-xs text-success">Subscribed!</p>}
          </div>
          <FooterLinkGroup title="Explore" links={FOOTER_SHOP} />
          <FooterLinkGroup title="Help" links={FOOTER_HELP} />
          <FooterLinkGroup title="Company" links={FOOTER_COMPANY} />
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-border/60 pt-8 sm:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground">
            <span className="rounded border px-2 py-1">UPI</span>
            <span className="rounded border px-2 py-1">Visa</span>
            <span className="rounded border px-2 py-1">Mastercard</span>
            <span className="rounded border px-2 py-1">COD</span>
          </div>
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} {SITE_NAME}. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
