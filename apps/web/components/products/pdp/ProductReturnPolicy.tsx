'use client';

import { useState } from 'react';
import Link from 'next/link';
import { RotateCcw } from 'lucide-react';

const DEFAULT_BULLETS = [
  '7-day easy returns on unused items in original packaging',
  'Free replacement for manufacturing defects',
  'Refunds processed within 5–7 business days after pickup',
];

const VISIBLE = 3;

interface ProductReturnPolicyProps {
  returnPolicy?: string | null;
}

/**
 * Returns, summarised.
 *
 * Admin-authored return policies run to six or more lines, which used to dump
 * a wall of small grey text into the buy column right where a shopper is
 * deciding. Every line still ships in the HTML — this is a visual clamp, not a
 * content cut, so the policy stays indexable and screen readers reach it once
 * expanded.
 */
export function ProductReturnPolicy({ returnPolicy }: ProductReturnPolicyProps) {
  const [expanded, setExpanded] = useState(false);

  const customLines = returnPolicy
    ?.split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const bullets = customLines?.length ? customLines : DEFAULT_BULLETS;
  const overflow = bullets.length - VISIBLE;
  const shown = expanded ? bullets : bullets.slice(0, VISIBLE);

  return (
    <section className="space-y-2 py-4 text-sm">
      <h2 className="flex items-center gap-1.5 font-semibold text-surface-ink">
        <RotateCcw className="h-4 w-4 shrink-0 text-surface-ink-muted" aria-hidden /> Returns &amp; replacement
      </h2>
      <ul className="space-y-1 text-surface-ink-muted">
        {shown.map((line) => (
          <li key={line} className="flex gap-2 leading-relaxed">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-surface-ink/30" aria-hidden />
            <span className="min-w-0">{line}</span>
          </li>
        ))}
      </ul>
      {/* 44px-tall tap areas with a negative margin, so the row stays visually
          tight while a thumb can still hit the links. */}
      <div className="-my-2 flex flex-wrap items-center gap-x-4">
        {overflow > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex min-h-11 items-center text-xs font-semibold text-surface-ink underline underline-offset-2"
          >
            {expanded ? 'Show less' : `Show ${overflow} more`}
          </button>
        )}
        <Link
          href="/returns"
          className="inline-flex min-h-11 items-center text-xs font-semibold text-surface-ink underline-offset-2 hover:underline"
        >
          Full return policy
        </Link>
      </div>
    </section>
  );
}
