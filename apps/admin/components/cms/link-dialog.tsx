'use client';

import { useEffect, useState } from 'react';
import { Button } from '@repo/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@repo/ui/dialog';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';

export interface LinkValue {
  href: string;
  newTab: boolean;
}

/** Accept absolute http(s), mailto:, tel:, and site-relative paths. */
export function validateLinkHref(raw: string): { ok: true; href: string } | { ok: false; error: string } {
  const value = raw.trim();
  if (!value) return { ok: false, error: 'Enter a URL.' };

  const lower = value.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return { ok: false, error: 'That URL scheme is not allowed.' };
  }

  // Internal link — the most common case for CMS cross-linking.
  if (value.startsWith('/')) return { ok: true, href: value };

  if (lower.startsWith('mailto:') || lower.startsWith('tel:')) return { ok: true, href: value };

  // Bare domain typed without a scheme: assume https rather than rejecting.
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { ok: false, error: 'Only http and https links are allowed.' };
    }
    if (!url.hostname.includes('.')) return { ok: false, error: 'That does not look like a valid URL.' };
    return { ok: true, href: withScheme };
  } catch {
    return { ok: false, error: 'That does not look like a valid URL.' };
  }
}

/**
 * Replaces the `window.prompt` link flow, which could not edit an existing
 * link's target, could not remove one, offered no new-tab option, and validated
 * nothing beyond blocking `javascript:`.
 */
export function LinkDialog({
  open,
  onOpenChange,
  initial,
  onSubmit,
  onRemove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: LinkValue | null;
  onSubmit: (value: LinkValue) => void;
  onRemove?: () => void;
}) {
  const [href, setHref] = useState('');
  const [newTab, setNewTab] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setHref(initial?.href ?? '');
    setNewTab(initial?.newTab ?? false);
    setError(null);
  }, [open, initial]);

  const submit = () => {
    const result = validateLinkHref(href);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSubmit({ href: result.href, newTab });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{initial ? 'Edit link' : 'Add link'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="cms-link-href">URL</Label>
            <Input
              id="cms-link-href"
              value={href}
              autoFocus
              onChange={(e) => {
                setHref(e.target.value);
                setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder="/policies/privacy-policy or https://example.com"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'cms-link-error' : 'cms-link-hint'}
            />
            {error ? (
              <p id="cms-link-error" className="text-xs text-destructive">
                {error}
              </p>
            ) : (
              <p id="cms-link-hint" className="text-xs text-muted-foreground">
                Use a path like <code>/blog/my-post</code> for pages on this site.
              </p>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-input"
              checked={newTab}
              onChange={(e) => setNewTab(e.target.checked)}
            />
            Open in a new tab
          </label>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          {initial && onRemove ? (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => {
                onRemove();
                onOpenChange(false);
              }}
            >
              Remove link
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={submit}>
              {initial ? 'Update' : 'Add link'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
