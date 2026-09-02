'use client';

import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Textarea } from '@repo/ui/textarea';

interface SeoEditorProps {
  metaTitle: string;
  metaDescription: string;
  onMetaTitleChange: (v: string) => void;
  onMetaDescriptionChange: (v: string) => void;
  fallbackTitle?: string;
}

export function SeoEditor({
  metaTitle,
  metaDescription,
  onMetaTitleChange,
  onMetaDescriptionChange,
  fallbackTitle,
}: SeoEditorProps) {
  const displayTitle = metaTitle || fallbackTitle || 'Page title';
  return (
    <div className="space-y-3 rounded-md border p-3">
      <p className="text-sm font-medium">SEO</p>
      <div className="space-y-1">
        <Label>Meta title</Label>
        <Input
          value={metaTitle}
          onChange={(e) => onMetaTitleChange(e.target.value)}
          placeholder={fallbackTitle ?? 'Meta title'}
          maxLength={70}
        />
      </div>
      <div className="space-y-1">
        <Label>Meta description</Label>
        <Textarea
          value={metaDescription}
          onChange={(e) => onMetaDescriptionChange(e.target.value)}
          placeholder="Short description for search results"
          maxLength={160}
          rows={3}
        />
      </div>
      <div className="rounded-md bg-muted/50 p-2 text-xs">
        <p className="font-medium text-primary">{displayTitle}</p>
        <p className="text-muted-foreground line-clamp-2">
          {metaDescription || 'Add a meta description to improve search appearance.'}
        </p>
      </div>
    </div>
  );
}
