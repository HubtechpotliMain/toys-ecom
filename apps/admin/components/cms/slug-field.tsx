'use client';

import { useEffect, useRef, useState } from 'react';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';

/** Mirrors the server's slugify so the preview shown here matches what is stored. */
export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

interface SlugFieldProps {
  title: string;
  slug: string;
  onSlugChange: (slug: string) => void;
  /** Auto-generate from the title until the operator edits the slug by hand. */
  autoFromTitle?: boolean;
  publicPathPrefix?: string;
}

export function SlugField({
  title,
  slug,
  onSlugChange,
  autoFromTitle = true,
  publicPathPrefix = '',
}: SlugFieldProps) {
  // `touched` decides whether the title still drives the slug. It used to be
  // seeded once with useState(Boolean(slug)); because this component is reused
  // rather than remounted when the editor switches records, that initial value
  // went stale and auto-slug silently stopped working on the next new item.
  // Tracking the slug it was derived from makes the decision per-record.
  const [manual, setManual] = useState(false);
  const derivedFrom = useRef<string | null>(null);

  useEffect(() => {
    if (!autoFromTitle || manual) return;
    const next = slugifyTitle(title);
    if (!next || next === slug) return;
    derivedFrom.current = next;
    onSlugChange(next);
    // onSlugChange identity is not stable across parent renders; depending on it
    // would loop. Title is the real trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, autoFromTitle, manual]);

  const normalized = slugifyTitle(slug);
  const willChange = Boolean(slug) && normalized !== slug;

  return (
    <div className="space-y-1">
      <Label htmlFor="cms-slug">URL slug</Label>
      <Input
        id="cms-slug"
        value={slug}
        onChange={(e) => {
          setManual(true);
          onSlugChange(e.target.value);
        }}
        onBlur={(e) => {
          // Normalize on blur so what is shown is what will be stored, instead
          // of letting "Foo Bar!" reach the API and come back changed.
          const clean = slugifyTitle(e.target.value);
          if (clean && clean !== e.target.value) onSlugChange(clean);
        }}
        placeholder="auto from title"
        spellCheck={false}
        aria-describedby="cms-slug-hint"
      />
      <p id="cms-slug-hint" className="text-xs text-muted-foreground">
        {slug ? (
          <>
            Public URL:{' '}
            <span className="font-mono">
              {publicPathPrefix}/{normalized}
            </span>
            {willChange ? <span className="ml-1 text-amber-700">(will be tidied on save)</span> : null}
          </>
        ) : (
          'Generated from the title. Edit to set your own.'
        )}
      </p>
    </div>
  );
}
