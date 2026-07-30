'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import type { ContentPageLink } from './ContentPageShell';

export function ContentRelatedLinks({ links }: { links: ContentPageLink[] }) {
  return (
    <section>
      <h2 className="mb-5 font-display text-xl font-bold tracking-tight text-foreground md:text-2xl">
        Related links
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((link, i) => (
          <motion.div
            key={link.href + link.label}
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.05, duration: 0.35 }}
          >
            <Link
              href={link.href}
              className="block rounded-2xl border border-border/70 bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-[#FFD400] hover:shadow-md"
            >
              <p className="font-semibold text-foreground">{link.label}</p>
              {link.description ? (
                <p className="mt-1 text-sm text-muted-foreground">{link.description}</p>
              ) : null}
            </Link>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
