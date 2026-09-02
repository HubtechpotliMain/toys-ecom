'use client';

import { useEffect, useState } from 'react';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';

function slugifyTitle(title: string): string {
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
  /** When true, auto-generate slug from title until user edits slug manually */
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
  const [touched, setTouched] = useState(Boolean(slug));

  useEffect(() => {
    if (!autoFromTitle || touched || !title.trim()) return;
    onSlugChange(slugifyTitle(title));
  }, [title, autoFromTitle, touched, onSlugChange]);

  return (
    <div className="space-y-1">
      <Label>URL slug</Label>
      <Input
        value={slug}
        onChange={(e) => {
          setTouched(true);
          onSlugChange(e.target.value);
        }}
        placeholder="auto from title"
      />
      {slug ? (
        <p className="text-xs text-muted-foreground">
          Public URL: {publicPathPrefix}/{slug}
        </p>
      ) : null}
    </div>
  );
}
