'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { FOOTER_COLORS } from './footer-data';
import { StationSign } from './FooterDecor';
import { useSiteChrome } from './SiteChromeContext';

type Col = {
  title: string;
  links: { href: string; label: string }[];
};

function LinkList({ links }: { links: Col['links'] }) {
  return (
    <ul className="space-y-2.5">
      {links.map((link) => (
        <li key={`${link.href}-${link.label}`}>
          <Link
            href={link.href}
            className="text-sm transition-colors hover:underline"
            style={{ color: FOOTER_COLORS.muted }}
          >
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function AccordionColumn({ title, links }: Col) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b" style={{ borderColor: 'rgba(11,18,32,0.12)' }}>
      <button
        type="button"
        className="flex w-full items-center justify-between py-4 text-left"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span
          className="font-display text-sm font-bold uppercase tracking-[0.14em]"
          style={{ color: FOOTER_COLORS.ink }}
        >
          {title}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          style={{ color: FOOTER_COLORS.ink }}
        />
      </button>
      {open ? (
        <div className="pb-4 pl-1">
          <LinkList links={links} />
        </div>
      ) : null}
    </div>
  );
}

export function FooterColumns() {
  const chrome = useSiteChrome();
  const columns: Col[] = chrome.columns.map((col) => ({
    title: col.title,
    links: col.links.map((l) => ({
      href: l.href?.trim() || '#',
      label: l.label,
    })),
  }));

  return (
    <section className="px-4 py-10 md:py-12">
      <div className="container mx-auto max-w-6xl">
        <div className="hidden gap-8 md:grid md:grid-cols-2 lg:grid-cols-4">
          {columns.map((col) => (
            <div key={col.title}>
              <StationSign label={col.title} />
              <LinkList links={col.links} />
            </div>
          ))}
        </div>
        <div className="md:hidden">
          {columns.map((col) => (
            <AccordionColumn key={col.title} {...col} />
          ))}
        </div>
      </div>
    </section>
  );
}
