'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Label } from '@repo/ui/label';
import { cn } from '@/lib/utils';

const STOREFRONT_ORIGIN =
  process.env.NEXT_PUBLIC_STOREFRONT_URL?.replace(/\/$/, '') ?? 'https://www.khilonajunction.com';

/**
 * Shows an entity's public path with copy and open affordances.
 *
 * The relative path is what's displayed and copied by default — that's the form
 * that's useful for internal linking inside other CMS content. The absolute URL
 * is available explicitly for sharing outside the admin.
 */
export function PublicPath({
  path,
  live,
  className,
}: {
  /** Relative public path, e.g. `/policies/privacy-policy`. */
  path: string;
  /** Whether the content is currently published — gates the Open button. */
  live?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState<'path' | 'url' | null>(null);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = useCallback(async (value: string, kind: 'path' | 'url') => {
    try {
      // navigator.clipboard is unavailable on insecure origins and can be
      // permission-denied; fall back rather than failing silently.
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const el = document.createElement('textarea');
        el.value = value;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopied(kind);
    } catch {
      // Last resort: surface the value so it can be copied by hand.
      window.prompt('Copy this path', value);
    }
  }, []);

  const absolute = `${STOREFRONT_ORIGIN}${path}`;

  return (
    <div className={cn('space-y-1.5', className)}>
      <Label>Public URL</Label>
      <div className="flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-1.5">
        <code className="min-w-0 flex-1 truncate font-mono text-xs" title={absolute}>
          {path}
        </code>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0"
          onClick={() => void copy(path, 'path')}
          title="Copy path"
          aria-label="Copy public path"
        >
          {copied === 'path' ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </Button>
        {live ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            asChild
            title="Open on storefront"
          >
            <a href={absolute} target="_blank" rel="noopener noreferrer" aria-label="Open on storefront">
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Button>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => void copy(absolute, 'url')}
        className="text-[11px] text-muted-foreground underline-offset-2 hover:underline"
      >
        {copied === 'url' ? 'Full URL copied' : 'Copy full URL instead'}
      </button>
    </div>
  );
}
